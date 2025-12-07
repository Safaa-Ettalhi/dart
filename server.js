require('dotenv').config();
const connectDB = require('./config/db');
const { startCronJobs } = require('./utils/cronJobs');
const app = require('./app');

connectDB().then(() => {
  startCronJobs();
  const PORT = process.env.PORT || 3000;
  const HOST = process.env.HOST || '0.0.0.0'; // Écouter sur toutes les interfaces
  
  app.listen(PORT, HOST, () => {
    console.log(` Server running on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
    console.log(`   CORS enabled for: ${process.env.CORS_ORIGIN || 'http://localhost:5173'}`);
  });
}).catch((error) => {
  console.error(' Failed to start server:', error);
  process.exit(1);
});
