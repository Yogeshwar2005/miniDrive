import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { useNavigate, Link } from "react-router-dom";
import FolderTree from "../components/FolderTree";

const API_BASE = "http://localhost:3000";

const Dashboard = () => {
  const [user, setUser] = useState(null);
  const [file, setFile] = useState(null);
  const navigate = useNavigate();

  const token = localStorage.getItem("token");
  const loggedInUser = JSON.parse(localStorage.getItem("loggedInUser"));

  const [currentFolder, setCurrentFolder] = useState(null);
  const [breadcrumbs, setBreadcrumbs] = useState([]);

  const [folderTree, setFolderTree] = useState([]);
  const [rootFiles, setRootFiles] = useState([]);

  const [showMoveModal, setShowMoveModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [destinationFolder, setDestinationFolder] = useState(null);
  const [destinationFolderName, setDestinationFolderName] = useState("");

  const authHeaders = {
    Authorization: `Bearer ${token}`,
  };

  useEffect(() => {
    if (!loggedInUser) {
      toast.error("Please login first");
      navigate("/login");
      return;
    }
    setUser(loggedInUser);
    loadFolderTree();
  }, []);

  const loadFolderTree = async () => {
    try {
      const res = await fetch(`${API_BASE}/folders/tree`, {
        headers: authHeaders,
      });
      const data = await res.json();

      setFolderTree(data.folders || []);
      setRootFiles(data.files || []);
    } catch (err) {
      toast.error("Failed to load folders");
    }
  };

  const goToRoot = () => {
    setCurrentFolder(null);
    setBreadcrumbs([]);
  };

  const openFolder = async (folder) => {
    try {
      const res = await fetch(`${API_BASE}/folders/${folder.id}`, {
        headers: authHeaders,
      });
      const data = await res.json();

      setCurrentFolder(folder.id);
      setBreadcrumbs(data.path || []);
    } catch (err) {
      toast.error("Failed to open folder");
    }
  };

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const handleUpload = () => {
    if (!file) {
      toast.error("No file selected");
      return;
    }

    if (file.size / 1024 > 1048576) {
      toast.error("File too big (Limit: 1GB)!");
      return;
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);

    reader.onload = async () => {
      const fileObj = {
        name: file.name,
        size: Math.ceil(file.size / 1024) + " KB",
        type: file.type,
        content: reader.result,
        folderId: currentFolder,
      };

      try {
        const res = await fetch(`${API_BASE}/files/upload`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify(fileObj),
        });

        if (res.ok) {
          toast.success("File uploaded successfully");
          setFile(null);
          loadFolderTree();
        } else {
          toast.error("Failed to upload");
        }
      } catch (error) {
        toast.error("Upload failed");
      }
    };
  };

  const removeFileFromTree = (nodes, fileId) =>
    nodes.map((node) => ({
      ...node,
      files: (node.files || []).filter((f) => f.id !== fileId),
      children: node.children ? removeFileFromTree(node.children, fileId) : [],
    }));

  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this file?")) return;

    try {
      const res = await fetch(`${API_BASE}/files/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });

      if (!res.ok) {
        toast.error("Failed to delete");
        return;
      }

      toast.success("Deleted");

      setRootFiles((prev) => prev.filter((f) => f.id !== id));
      setFolderTree((prev) => removeFileFromTree(prev, id));
    } catch (err) {
      toast.error("Delete error");
      return;
    }

    loadFolderTree();
  };

  const createFolder = async () => {
    const name = prompt("Enter folder name");
    if (!name) return;

    try {
      const res = await fetch(`${API_BASE}/folders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          name,
          parentFolderId: currentFolder,
        }),
      });

      if (!res.ok) {
        toast.error("Couldn't create folder");
        return;
      }

      toast.success("Folder created");
      loadFolderTree();
    } catch (err) {
      toast.error("Couldn't create folder");
    }
  };

  const renameFolder = async (folder) => {
    const newName = prompt("New folder name", folder.name);
    if (!newName || newName === folder.name) return;

    try {
      const res = await fetch(`${API_BASE}/folders/${folder.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ name: newName }),
      });

      if (res.ok) {
        toast.success("Folder renamed");
        loadFolderTree();
      } else {
        toast.error("Rename failed");
      }
    } catch (err) {
      toast.error("Rename failed");
    }
  };

  const deleteFolder = async (id) => {
    if (!window.confirm("Delete this folder?")) return;

    try {
      const res = await fetch(`${API_BASE}/folders/${id}`, {
        method: "DELETE",
        headers: authHeaders,
      });

      if (res.ok) {
        toast.success("Folder deleted");
        loadFolderTree();
      } else {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error || "Delete failed");
      }
    } catch (err) {
      toast.error("Delete failed");
    }
  };

  const openMoveModal = (file) => {
    if (!file) {
      toast.error("Invalid file");
      return;
    }

    setSelectedFile(file);
    setShowMoveModal(true);
  };

  const closeMoveModal = () => {
    setShowMoveModal(false);
    setSelectedFile(null);
    setDestinationFolder(null);
    setDestinationFolderName("");
  };

  const moveFile = async () => {
    if (!selectedFile) {
      toast.error("No file selected");
      return;
    }

    if (!destinationFolder) {
      toast.error("Select destination folder");
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/files/${selectedFile.id}/move`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({ folderId: destinationFolder }),
      });

      if (res.ok) {
        toast.success("Moved");
        closeMoveModal();
        loadFolderTree();
      } else {
        toast.error("Move failed");
      }
    } catch (err) {
      toast.error("Move failed");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("loggedInUser");
    localStorage.removeItem("token");
    localStorage.removeItem("email");
    toast.success("Logged out successfully");
    navigate("/login");
  };

  if (!user) return null;

  return (
    <div className="dashboard-box">
      <h2>
        Name: {user.fname} {user.lname}
      </h2>
      <h2>Email: {user.email}</h2>

      <br />
      <input className="browse-btn" type="file" onChange={handleFileChange} />
      <button className="upload-btn" onClick={handleUpload}>
        Upload
      </button>

      <br />
      <br />

      <div className="breadcrumbs">
        <span onClick={goToRoot} className="crumb">
          Root
        </span>
        {breadcrumbs.map((folder) => (
          <span key={folder.id}>
            {" > "}
            <span className="crumb">{folder.name}</span>
          </span>
        ))}
      </div>

      <div id="display-folders-files">
        {rootFiles.length > 0 && (
          <div className="file-list">
            {rootFiles.map((f) => (
              <div key={f.id} className="uploaded-files">
                <b>📄 {f.name}</b> ({f.size})
                <a href={f.content} download={f.name} className="download-btn">
                  Download
                </a>
                <button className="move-btn" onClick={() => openMoveModal(f)}>
                  Move
                </button>
                <button
                  className="delete-btn"
                  onClick={() => handleDelete(f.id)}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}

        <FolderTree
          folders={folderTree}
          onSelect={openFolder}
          onMove={openMoveModal}
          onDelete={handleDelete}
          onRename={renameFolder}
          onDeleteFolder={deleteFolder}
          rootLevel
        />

        {showMoveModal && selectedFile && (
          <div className="modal-overlay">
            <div className="modal">
              <h3>Move "{selectedFile.name}"</h3>

              <FolderTree
                folders={folderTree}
                onSelect={(folder) => {
                  if (folder.id === currentFolder) {
                    toast.error("File already in this folder");
                    return;
                  }
                  setDestinationFolder(folder.id);
                  setDestinationFolderName(folder.name);
                }}
                rootLevel
                pickerMode
              />

              {destinationFolder && (
                <p>Moving to: 📁 {destinationFolderName}</p>
              )}

              <br />

              <button onClick={closeMoveModal}>Cancel</button>
              <button className="move-btn" onClick={moveFile}>
                Move
              </button>
            </div>
          </div>
        )}
      </div>

      <button className="new-folder-btn" onClick={createFolder}>
        New Folder
      </button>

      <br />
      <br />
      <div className="buttons">
        <Link className="link-btn" to="/">
          Back
        </Link>
        <button className="btn" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </div>
  );
};

export default Dashboard;
