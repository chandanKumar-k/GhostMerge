exports.sale = (subtotal, member) => member ? Math.floor(subtotal * 60 / 100) : 0;
