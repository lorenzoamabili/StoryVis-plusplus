module.exports = {
  apps: [{
    name: 'storyvis-backend',
    script: './server.js',
    node_args: '--no-deprecation',
    // Single instance only: backend/data/*.json is a flat-file store with no
    // cross-process locking, so multiple cluster workers writing the same
    // collection file concurrently would race and lose data.
    instances: 1,
    exec_mode: 'fork',
    watch: false,
    env: {
      NODE_ENV: 'development',
      PORT: 4000
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 4000
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    max_memory_restart: '512M',
    restart_delay: 3000,
    max_restarts: 10
  }]
};
