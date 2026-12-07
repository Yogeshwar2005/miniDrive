import pool from "../db/pool.js";

export const uploadFile = async (req, res) => {
  const file = req.body;
  const ownerId = req.user.id;

  try {
    if (file.folderId) {
      const folder = await pool.query(
        `SELECT id FROM folders WHERE id = $1 AND owner_id = $2`,
        [file.folderId, ownerId],
      );

      if (!folder.rows.length) {
        return res.status(404).json({ error: "Destination folder not found" });
      }
    }

    const result = await pool.query(
      `INSERT INTO files(owner_id, folder_id, name, size, type, uploaddate, content) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        ownerId,
        file.folderId || null,
        file.name,
        file.size,
        file.type,
        new Date(),
        file.content,
      ],
    );

    res
      .status(201)
      .json({ file: result.rows[0], message: "File uploaded succesfully" });
  } catch (error) {
    console.log(error);
    res.status(500).json({ error: "File upload failed" });
  }
};

export const getFiles = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const folderId = req.query.folderId;

    let files;

    if (folderId) {
      files = await pool.query(
        `
        SELECT *
        FROM files
        WHERE owner_id = $1
        AND folder_id = $2
        ORDER BY uploaddate DESC
        `,
        [ownerId, folderId],
      );
    } else {
      files = await pool.query(
        `
        SELECT *
        FROM files
        WHERE owner_id = $1
        AND folder_id IS NULL
        ORDER BY uploaddate DESC
        `,
        [ownerId],
      );
    }

    res.json({ files: files.rows });
  } catch (error) {
    res.status(500).json({ error: "Error fetching files" });
  }
};

export const deleteFile = async (req, res) => {
  const fileId = req.params.id;
  const ownerId = req.user.id;

  try {
    const result = await pool.query(
      `
      DELETE FROM files
      WHERE id = $1
      AND owner_id = $2
      RETURNING *
      `,
      [fileId, ownerId],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        error: "File not found",
      });
    }
  } catch (error) {
    res.status(500).json({ error: "Failed to delete file" });
  }
};

export const moveFile = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const fileId = req.params.id;
    const { folderId } = req.body;

    if (folderId !== null && folderId !== undefined) {
      const folder = await pool.query(
        `
        SELECT id
        FROM folders
        WHERE id = $1
        AND owner_id = $2
        `,
        [folderId, ownerId],
      );

      if (!folder.rows.length) {
        return res.status(404).json({
          error: "Destination folder not found",
        });
      }
    }

    const result = await pool.query(
      `
      UPDATE files
      SET folder_id = $1
      WHERE id = $2
      AND owner_id = $3
      RETURNING *
      `,
      [folderId ?? null, fileId, ownerId],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        error: "File not found",
      });
    }

    res.json({
      message: "File moved successfully",
      file: result.rows[0],
    });
  } catch (err) {
    console.error(err);

    res.status(500).json({
      error: "Move failed",
    });
  }
};
