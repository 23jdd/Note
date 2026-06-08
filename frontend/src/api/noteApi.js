import * as Backend from "../../bindings/changeme/noteservice.js";

export async function createNote() {
    return Backend.CreateNote();
}

export async function updateNote(id, title, content, group, image) {
    return Backend.UpdateNote(id, title, content, group, image || "");
}

export async function deleteNote(id) {
    return Backend.DeleteNote(id);
}

export async function getNote(id) {
    return Backend.GetNote(id);
}

export async function listNotes() {
    return Backend.ListNotes();
}

export async function searchNotes(query) {
    return Backend.SearchNotes(query);
}

export async function getNotesByGroup(group) {
    return Backend.GetNotesByGroup(group);
}

export async function listGroups() {
    return Backend.ListGroups();
}

export async function addGroup(name) {
    return Backend.AddGroup(name);
}

export async function deleteGroup(name) {
    return Backend.DeleteGroup(name);
}
