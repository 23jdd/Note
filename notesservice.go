package main

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

const defaultGroup = "通用"

type NoteService struct {
	db *sql.DB
}

type Note struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Content   string `json:"content"`
	Group     string `json:"group"`
	Image     string `json:"image"`
	CreatedAt int64  `json:"createdAt"`
	UpdatedAt int64  `json:"updatedAt"`
}

func NewNoteService(dbPath string) (*NoteService, error) {
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	s := &NoteService{db: db}
	if err := s.migrate(); err != nil {
		return nil, err
	}
	return s, nil
}

func (s *NoteService) migrate() error {
	_, err := s.db.Exec(`
		CREATE TABLE IF NOT EXISTS notes (
			id         TEXT PRIMARY KEY,
			title      TEXT NOT NULL DEFAULT '未命名',
			content    TEXT NOT NULL DEFAULT '',
			grp        TEXT NOT NULL DEFAULT '通用',
			image      TEXT NOT NULL DEFAULT '',
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		);
		CREATE TABLE IF NOT EXISTS groups (
			name TEXT PRIMARY KEY
		);
		INSERT OR IGNORE INTO groups (name) VALUES ('通用');
	`)
	return err
}

// ========== 笔记 CRUD ==========

func (s *NoteService) CreateNote() (Note, error) {
	id := generateID()
	now := time.Now().UnixMilli()
	_, err := s.db.Exec(
		`INSERT INTO notes (id, title, content, grp, image, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, "未命名", "", defaultGroup, "", now, now,
	)
	if err != nil {
		return Note{}, err
	}
	return Note{
		ID:        id,
		Title:     "未命名",
		Content:   "",
		Group:     defaultGroup,
		Image:     "",
		CreatedAt: now,
		UpdatedAt: now,
	}, nil
}

func (s *NoteService) UpdateNote(id, title, content, group, image string) (Note, error) {
	now := time.Now().UnixMilli()
	result, err := s.db.Exec(
		`UPDATE notes SET title=?, content=?, grp=?, image=?, updated_at=? WHERE id=?`,
		title, content, group, image, now, id,
	)
	if err != nil {
		return Note{}, err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return Note{}, errors.New("note not found")
	}
	if group != "" {
		s.db.Exec(`INSERT OR IGNORE INTO groups (name) VALUES (?)`, group)
	}
	var note Note
	err = s.db.QueryRow(
		`SELECT id, title, content, grp, image, created_at, updated_at FROM notes WHERE id=?`,
		id,
	).Scan(&note.ID, &note.Title, &note.Content, &note.Group, &note.Image, &note.CreatedAt, &note.UpdatedAt)
	if err != nil {
		return Note{}, err
	}
	return note, nil
}

func (s *NoteService) DeleteNote(id string) error {
	result, err := s.db.Exec(`DELETE FROM notes WHERE id=?`, id)
	if err != nil {
		return err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return errors.New("note not found")
	}
	return nil
}

func (s *NoteService) GetNote(id string) (Note, error) {
	var note Note
	err := s.db.QueryRow(
		`SELECT id, title, content, grp, image, created_at, updated_at FROM notes WHERE id=?`,
		id,
	).Scan(&note.ID, &note.Title, &note.Content, &note.Group, &note.Image, &note.CreatedAt, &note.UpdatedAt)
	if err == sql.ErrNoRows {
		return Note{}, errors.New("note not found")
	}
	if err != nil {
		return Note{}, err
	}
	return note, nil
}

func (s *NoteService) ListNotes() ([]Note, error) {
	return s.queryNotes(`SELECT id, title, content, grp, image, created_at, updated_at FROM notes ORDER BY updated_at DESC`)
}

func (s *NoteService) SearchNotes(query string) ([]Note, error) {
	q := "%" + strings.ToLower(query) + "%"
	return s.queryNotes(
		`SELECT id, title, content, grp, image, created_at, updated_at FROM notes
		 WHERE LOWER(title) LIKE ? OR LOWER(content) LIKE ?
		 ORDER BY updated_at DESC`,
		q, q,
	)
}

func (s *NoteService) GetNotesByGroup(group string) ([]Note, error) {
	if group == "" || group == "All" {
		return s.queryNotes(`SELECT id, title, content, grp, image, created_at, updated_at FROM notes ORDER BY updated_at DESC`)
	}
	return s.queryNotes(
		`SELECT id, title, content, grp, image, created_at, updated_at FROM notes
		 WHERE grp=? ORDER BY updated_at DESC`,
		group,
	)
}

// ========== 分组管理 ==========

func (s *NoteService) ListGroups() ([]string, error) {
	return s.listGroupsLocked()
}

func (s *NoteService) AddGroup(name string) ([]string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, errors.New("group name cannot be empty")
	}
	_, err := s.db.Exec(`INSERT OR IGNORE INTO groups (name) VALUES (?)`, name)
	if err != nil {
		return nil, err
	}
	return s.listGroupsLocked()
}

func (s *NoteService) DeleteGroup(name string) ([]string, error) {
	if name == defaultGroup {
		return nil, errors.New("cannot delete default group")
	}
	result, err := s.db.Exec(`DELETE FROM groups WHERE name=?`, name)
	if err != nil {
		return nil, err
	}
	n, _ := result.RowsAffected()
	if n == 0 {
		return nil, errors.New("group not found")
	}
	now := time.Now().UnixMilli()
	s.db.Exec(`UPDATE notes SET grp=?, updated_at=? WHERE grp=?`, defaultGroup, now, name)
	return s.listGroupsLocked()
}

// ========== 内部方法 ==========

func (s *NoteService) queryNotes(query string, args ...interface{}) ([]Note, error) {
	rows, err := s.db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var notes []Note
	for rows.Next() {
		var n Note
		if err := rows.Scan(&n.ID, &n.Title, &n.Content, &n.Group, &n.Image, &n.CreatedAt, &n.UpdatedAt); err != nil {
			return nil, err
		}
		notes = append(notes, n)
	}
	return notes, rows.Err()
}

func (s *NoteService) listGroupsLocked() ([]string, error) {
	rows, err := s.db.Query(`SELECT name FROM groups ORDER BY name`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var groups []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, err
		}
		groups = append(groups, name)
	}
	return groups, rows.Err()
}

func generateID() string {
	b := make([]byte, 8)
	rand.Read(b)
	return hex.EncodeToString(b)
}
