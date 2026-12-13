const http = require('http');

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(`Hello from Node.js (${process.version})!\n`);
});

server.listen(3000, '127.0.0.1', () => {
  console.log('Node.js server listening on 127.0.0.1:3000');
});
