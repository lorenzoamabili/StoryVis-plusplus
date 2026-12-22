require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
require('rootpath')();

const express = require('express');
const app = express();
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const errorHandler = require('_helpers/error-handler');

// security headers
app.use(helmet());

// gzip compression
app.use(compression());

// request logging (skip in test)
if (process.env.NODE_ENV !== 'test') {
    app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: '10mb' }));

const rawOrigins = (process.env.CORS_ORIGIN || 'http://localhost:4200').split(',').map(s => s.trim());
const allowedOrigins = rawOrigins.length === 1 ? rawOrigins[0] : rawOrigins;
app.use(cors({ origin: allowedOrigins }));

// rate limiting on AI endpoint (slow, expensive per request)
const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    message: { message: 'Too many AI requests, please wait before sending another' }
});
app.use('/ai/chat', aiLimiter);

// health check
app.get('/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// api routes
app.use('/ai', require('./ai/ai.controller'));
app.use('/provGraphs', require('./provGraphs/provGraphs.controller'));
app.use('/textReports', require('./textReports/textReports.controller'));
app.use('/stories', require('./stories/stories.controller'));
app.use('/provGraphsStudy', require('./provGraphsStudy/provGraphsStudy.controller'));
app.use('/storiesStudy', require('./storiesStudy/storiesStudy.controller'));
app.use('/textReportsStudy', require('./textReportsStudy/textReportsStudy.controller'));

// 404 for unknown routes
app.use((req, res) => res.status(404).json({ message: 'Not found' }));

// global error handler
app.use(errorHandler);

// start server
const port = process.env.PORT || (process.env.NODE_ENV === 'production' ? 3000 : 4000);
const server = app.listen(port, function () {
    console.log('Server listening on port ' + port);
});

// prevent unhandled async errors from crashing the process
process.on('unhandledRejection', (reason) => {
    console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
    console.error('[uncaughtException]', err);
});

// graceful shutdown
process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
});
