const store = require('_helpers/fileStore');
const COLLECTION = 'textReportsStudy';

module.exports = { getAll, getById, create, delete: _delete };

async function create(textReport) {
    await store.create(COLLECTION, textReport);
}

async function getAll({ limit = 100, skip = 0, IDcreator } = {}) {
    return store.getAll(COLLECTION, { limit, skip, IDcreator });
}

async function getById(id) {
    return store.getById(COLLECTION, id);
}

async function _delete(id) {
    await store.deleteById(COLLECTION, id);
}
