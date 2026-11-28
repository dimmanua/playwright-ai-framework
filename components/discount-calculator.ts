export function renderDiscountCalculator(): string {
  return `<!doctype html>
    <html lang="en">
      <head><meta charset="utf-8"><title>Discount calculator</title></head>
      <body>
        <main>
          <h1>Discount calculator</h1>
          <label for="price">Original price</label>
          <input id="price" type="number" value="100">
          <label for="discount">Discount percent</label>
          <input id="discount" type="number" value="20">
          <button id="calculate" type="button">Calculate total</button>
          <output id="total" aria-live="polite">Not calculated</output>
        </main>
        <script>
          document.querySelector('#calculate').addEventListener('click', () => {
            const price = Number(document.querySelector('#price').value);
            const discount = Number(document.querySelector('#discount').value);
            const discountAmount = price * (discount / 100);
            const remainingPrice = price - discountAmount;
            document.querySelector('#total').textContent = String(remainingPrice);
          });
        </script>
      </body>
    </html>`;
}
