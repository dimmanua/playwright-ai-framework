import { createServer } from 'http';
import { renderDiscountCalculator } from '../components/discount-calculator';

const server = createServer((_request, response) => {
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  response.end(renderDiscountCalculator());
});

server.listen(4178, '127.0.0.1', () => {
  console.log('Controlled remediation scenario listening at http://127.0.0.1:4178');
});
