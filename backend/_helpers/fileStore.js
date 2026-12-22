// Flat-file JSON storage — replaces MongoDB/Mongoose. One file per collection
// under backend/data/, each holding a JSON array of documents. Fine for this
// app's scale (single-user-ish research tool, no concurrent writers to speak of).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '../data');

function ensureDir() {
    if (!fs.existsSync(DATA_DIR)) { fs.mkdirSync(DATA_DIR, { recursive: true }); }
}

function filePath(collection) {
    return path.join(DATA_DIR, `${collection}.json`);
}

function readAll(collection) {
    ensureDir();
    const fp = filePath(collection);
    if (!fs.existsSync(fp)) { return []; }
    try {
        const raw = fs.readFileSync(fp, 'utf8');
        return raw ? JSON.parse(raw) : [];
    } catch (err) {
        console.error(`[fileStore] failed to read ${collection}.json:`, err.message);
        return [];
    }
}

function writeAll(collection, docs) {
    ensureDir();
    fs.writeFileSync(filePath(collection), JSON.stringify(docs));
}

async function create(collection, data) {
    const docs = readAll(collection);
    const id = crypto.randomUUID();
    const doc = { ...data, _id: id, id, createdDate: new Date().toISOString() };
    docs.push(doc);
    writeAll(collection, docs);
    return doc;
}

async function getAll(collection, { limit = 100, skip = 0, IDcreator, exclude = [] } = {}) {
    let docs = readAll(collection);
    if (IDcreator) { docs = docs.filter(d => d.IDcreator === IDcreator); }
    docs = docs
        .slice()
        .sort((a, b) => new Date(b.createdDate) - new Date(a.createdDate))
        .slice(skip, skip + limit);
    if (exclude.length) {
        docs = docs.map(d => {
            const copy = { ...d };
            exclude.forEach(f => delete copy[f]);
            return copy;
        });
    }
    return docs;
}

async function getById(collection, id) {
    const docs = readAll(collection);
    return docs.find(d => d._id === id || d.id === id) || null;
}

async function deleteById(collection, id) {
    const docs = readAll(collection);
    const next = docs.filter(d => d._id !== id && d.id !== id);
    writeAll(collection, next);
}

module.exports = { create, getAll, getById, deleteById };
