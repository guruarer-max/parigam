// Simple Node.js test to check if server is responding
const http = require('http');

const options = {
  hostname: 'localhost',
  port: 3000,
  path: '/login',
  method: 'GET',
  timeout: 5000
};

console.log('Testing server on http://localhost:3000/login...\n');

const req = http.request(options, (res) => {
  console.log('STATUS:', res.statusCode);
  console.log('HEADERS:', res.headers);
  console.log('\nServer is responding!');
  
  res.on('data', (chunk) => {
    // Just consume the data
  });
  
  res.on('end', () => {
    console.log('\nSUCCESS: Login page is accessible');
    console.log('\nTest Credentials:');
    console.log('  Email: test@example.com');
    console.log('  Password: test123');
    console.log('\nAlternatively, try:');
    console.log('  Email: admin@example.com');
    console.log('  Password: password');
    process.exit(0);
  });
});

req.on('error', (error) => {
  console.error('ERROR: Could not connect to server');
  console.error('Details:', error.message);
  console.error('\nPlease make sure:');
  console.error('  1. npm start is running');
  console.error('  2. Server has started (check for "Server running on port 3000")');
  console.error('  3. Wait a moment for server to fully initialize');
  process.exit(1);
});

req.on('timeout', () => {
  req.destroy();
  console.error('ERROR: Request timeout - server not responding');
  process.exit(1);
});

req.end();
