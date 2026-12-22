def sale(subtotal, member):
    return subtotal * 60 // 100 if member else 0
