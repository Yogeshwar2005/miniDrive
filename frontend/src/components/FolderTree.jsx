import React, { useState } from "react";

const FolderNode = ({ folder, onSelect, onMove, onDelete, onRename, onDeleteFolder, pickerMode }) => {
  const [expanded, setExpanded] = useState(false);

  const toggleExpand = () => {
    setExpanded((prev) => !prev);
    onSelect(folder);
  };

  return (
    <div className="folder-node">
      <div className="folder-label">
        <span onClick={toggleExpand} className="folder-name">
          {expanded ? "📂" : "📁"} {folder.name}
        </span>

        {!pickerMode && (
          <div className="folder-actions">
            <button
              className="rename-btn"
              onClick={(e) => {
                e.stopPropagation();
                onRename(folder);
              }}
            >
              Rename
            </button>
            <button
              className="delete-btn"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteFolder(folder.id);
              }}
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {expanded && (
        <div className="folder-children">
          {!pickerMode && Array.isArray(folder.files) && folder.files.length > 0 && (
            <div className="file-list">
              {folder.files.map((f) => (
                <div key={f.id} className="uploaded-files">
                  <b>📄 {f.name}</b> ({f.size})
                  <a href={f.content} download={f.name} className="download-btn">
                    Download
                  </a>
                  <button className="move-btn" onClick={() => onMove(f)}>
                    Move
                  </button>
                  <button className="delete-btn" onClick={() => onDelete(f.id)}>
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}

          {folder.children && folder.children.length > 0 && (
            <FolderTree
              folders={folder.children}
              onSelect={onSelect}
              onMove={onMove}
              onDelete={onDelete}
              onRename={onRename}
              onDeleteFolder={onDeleteFolder}
              pickerMode={pickerMode}
            />
          )}
        </div>
      )}
    </div>
  );
};

const FolderTree = ({ folders, onSelect, onMove, onDelete, onRename, onDeleteFolder, rootLevel, pickerMode }) => {
  if (!Array.isArray(folders)) return null;

  return (
    <div className={`folder-tree${rootLevel ? " root-level" : ""}`}>
      {folders.map((folder) => (
        <FolderNode
          key={folder.id}
          folder={folder}
          onSelect={onSelect}
          onMove={onMove}
          onDelete={onDelete}
          onRename={onRename}
          onDeleteFolder={onDeleteFolder}
          pickerMode={pickerMode}
        />
      ))}
    </div>
  );
};

export default FolderTree;