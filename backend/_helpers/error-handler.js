module.exports = errorHandler;

function errorHandler(err, req, res, next) {
    if (typeof err === 'string') {
        return res.status(400).json({ message: err });
    }

    console.error('[error-handler]', err);
    const message = process.env.NODE_ENV === 'production' ? 'Internal server error' : (err.message || 'Internal server error');
    return res.status(500).json({ message });
}