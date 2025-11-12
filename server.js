require('dotenv').config();
const connectDB = require('./config/db');
const { startCronJobs } = require('./utils/cronJobs');
const app = require('./app');

connectDB().then(() => {
  startCronJobs();
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
});
