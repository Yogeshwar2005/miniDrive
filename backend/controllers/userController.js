import jwt from "jsonwebtoken";
import pool from "../db/pool.js";
import bcrypt from "bcrypt";
import { sendOTP, verifyOTP } from "./otpController.js";

export const registerUser = async (req, res) => {
  const user = req.body;
  const hashedPassword = await bcrypt.hash(user.password, 10);

  try {
    const users = await pool.query(
      `SELECT * FROM USERS WHERE email=$1 OR phonenumber=$2`,
      [user.email, user.phoneNumber],
    );
    if (users.rows.length !== 0) {
      res.status(401).json({ error: "User already exists" });
      return;
    }
    const result = await pool.query(
      `INSERT INTO users(fname, lname, age, phoneNumber, password,email) VALUES ($1, $2, $3, $4, $5 ,$6) RETURNING *`,
      [
        user.fname,
        user.lname,
        user.age,
        user.phoneNumber,
        hashedPassword,
        user.email,
      ],
    );

    res
      .status(201)
      .json({ user: result.rows[0], message: "Registered succesfully" });
  } catch (error) {
    console.log(error);
    res.status(401).json({ error: "Unknown Error" });
  }
};

export const loginUser = async (req, res) => {
  const { email, password } = req.body;
  console.log(email);

  try {
    const result = await pool.query(`SELECT * FROM USERS WHERE email=$1`, [
      email,
    ]);
    if (result.rows.length === 0) {
      res.status(401).json({ error: "Invalid User" });
      return;
    }
    const isValid = await bcrypt.compare(password, result.rows[0].password);
    if (!isValid) {
      res.status(401).json({ error: "wrong password" });
      return;
    }

    const user = result.rows[0];

    try {
      await sendOTP(email);
    } catch (error) {
      res.status(500).json({ message: "could not send otp" });
      return;
    }

    res.status(200).json({
      message: "OTP sent succesfully",
      email: user.email,
    });
    return;
  } catch (error) {
    console.log("Login failed");
    res.status(500).json({ error: error });
  }
};
