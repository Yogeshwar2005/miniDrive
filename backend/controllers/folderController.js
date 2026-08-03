import pool from "../db/pool.js";

export const createFolder = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const { name, parentFolderId } = req.body;

    if (parentFolderId) {
      const parent = await pool.query(
        `
        SELECT *
        FROM folders
        WHERE id = $1
        AND owner_id = $2
        `,
        [parentFolderId, ownerId],
      );

      if (!parent.rows.length) {
        return res.status(404).json({
          error: "Parent folder not found",
        });
      }
    }

    const folder = await pool.query(
      `
      INSERT INTO folders
      (
        name,
        owner_id,
        parent_folder_id
      )
      VALUES ($1,$2,$3)
      RETURNING *
      `,
      [name, ownerId, parentFolderId || null],
    );

    res.status(201).json(folder.rows[0]);
  } catch (err) {
    console.log(err);

    res.status(500).json({
      error: "Couldn't create folder",
    });
  }
};

export const getRootFolders = async (req, res) => {
  try {
    const ownerId = req.user.id;

    const folders = await pool.query(
      `
      SELECT *
      FROM folders
      WHERE owner_id = $1
      AND parent_folder_id IS NULL
      ORDER BY name
      `,
      [ownerId],
    );

    const files = await pool.query(
      `
      SELECT *
      FROM files
      WHERE owner_id = $1
      AND folder_id IS NULL
      ORDER BY uploaddate DESC
      `,
      [ownerId],
    );

    res.json({
      folders: folders.rows,
      files: files.rows,
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      error: "Couldn't load root",
    });
  }
};

export const getFolderContents = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const folderId = req.params.id;

    const folder = await pool.query(
      `
      SELECT *
      FROM folders
      WHERE id = $1
      AND owner_id = $2
      `,
      [folderId, ownerId],
    );

    if (!folder.rows.length) {
      return res.status(404).json({
        error: "Folder not found",
      });
    }

    const subFolders = await pool.query(
      `
      SELECT *
      FROM folders
      WHERE parent_folder_id = $1
      AND owner_id = $2
      ORDER BY name
      `,
      [folderId, ownerId],
    );

    const files = await pool.query(
      `
      SELECT *
      FROM files
      WHERE folder_id = $1
      AND owner_id = $2
      ORDER BY uploaddate DESC
      `,
      [folderId, ownerId],
    );

    const path = await getFolderPath(folderId);

    res.json({
      folder: folder.rows[0],
      folders: subFolders.rows,
      files: files.rows,
      path: path,
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      error: "Couldn't fetch folder",
    });
  }
};

export const renameFolder = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const folderId = req.params.id;
    const { name } = req.body;

    const result = await pool.query(
      `
      UPDATE folders
      SET name = $1
      WHERE id = $2
      AND owner_id = $3
      RETURNING *
      `,
      [name, folderId, ownerId],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        error: "Folder not found",
      });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.log(err);

    res.status(500).json({
      error: "Rename failed",
    });
  }
};

export const deleteFolder = async (req, res) => {
  try {
    const ownerId = req.user.id;
    const folderId = req.params.id;

    const subFolders = await pool.query(
      `
      SELECT id
      FROM folders
      WHERE parent_folder_id = $1
      AND owner_id = $2
      `,
      [folderId, ownerId],
    );

    if (subFolders.rows.length) {
      return res.status(400).json({
        error: "Folder contains subfolders",
      });
    }

    const files = await pool.query(
      `
      SELECT id
      FROM files
      WHERE folder_id = $1
      AND owner_id = $2
      `,
      [folderId, ownerId],
    );

    if (files.rows.length) {
      return res.status(400).json({
        error: "Folder contains files",
      });
    }

    const result = await pool.query(
      `
      DELETE FROM folders
      WHERE id = $1
      AND owner_id = $2
      RETURNING *
      `,
      [folderId, ownerId],
    );

    if (!result.rows.length) {
      return res.status(404).json({
        error: "Folder not found",
      });
    }

    res.json({
      message: "Folder deleted successfully",
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      error: "Delete failed",
    });
  }
};

async function getFolderPath(folderId) {
  const path = [];

  let currentId = folderId;

  while (currentId !== null) {
    const result = await pool.query(
      `
      SELECT id, name, parent_folder_id
      FROM folders
      WHERE id = $1
      `,
      [currentId],
    );

    if (result.rows.length === 0) break;

    const folder = result.rows[0];

    path.unshift({
      id: folder.id,
      name: folder.name,
    });

    currentId = folder.parent_folder_id;
  }

  return path;
}

export const getFolderTree = async (req, res) => {
  try {
    const ownerId = req.user.id;

    const foldersResult = await pool.query(
      `
      SELECT id, name, parent_folder_id
      FROM folders
      WHERE owner_id = $1
      ORDER BY name
      `,
      [ownerId]
    );

    const filesResult = await pool.query(
      `
      SELECT id, name, size, type, content, uploaddate, folder_id
      FROM files
      WHERE owner_id = $1
      ORDER BY name
      `,
      [ownerId]
    );

    const folders = foldersResult.rows;
    const files = filesResult.rows;

    const map = {};

    folders.forEach((folder) => {
      map[folder.id] = {
        ...folder,
        children: [],
        files: [],
      };
    });

    const rootFiles = [];

    files.forEach((file) => {
      if (file.folder_id !== null && map[file.folder_id]) {
        map[file.folder_id].files.push(file);
      } else if (file.folder_id === null) {
        rootFiles.push(file);
      }
    });

    const tree = [];

    folders.forEach((folder) => {
      if (folder.parent_folder_id === null) {
        tree.push(map[folder.id]);
      } else {
        map[folder.parent_folder_id].children.push(map[folder.id]);
      }
    });

    res.json({ folders: tree, files: rootFiles });
  } catch (error) {
    console.log(error);
    res.status(500).json({
      error: "Could not load tree",
    });
  }
};