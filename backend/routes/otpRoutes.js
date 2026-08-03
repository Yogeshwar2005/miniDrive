import express from "express";
import { sendOTP, verifyOTP } from "../controllers/otpController.js";
import pool from "../db/pool.js";
import jwt from "jsonwebtoken";

const router = express.Router();

router.post("/send-otp", async (req, res) => {
  const { email } = req.body;
  try {
    await sendOTP(email);
    res.status(200).json({ message: "OTP sent succesfully" });
  } catch (error) {
    console.log("Failed to send OTP: ", error);
    res.status(500).json({ error: "Failed to send OTP" });
  }
});

router.post("/verify-otp", async (req, res) => {
  const { email, otp } = req.body;
  const result = verifyOTP(email, otp);
  if (!result.success) {
    return res.status(401).json({
      error: result.message
    });
  }

 try {
    const userResult = await pool.query(
      "SELECT id, email, fname, lname FROM users WHERE email = $1",
      [email]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        error: "User not found"
      });
    }

    const user = userResult.rows[0];

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN
      }
    );

    return res.status(200).json({
      message: "Login successful",
      token,
      user
    });

  } catch (err) {
    console.error(err);

    return res.status(500).json({
      error: "Server error"
    });
  }

  
  res.status(200).json({ user: user ,message: result.message });
});

export default router;
