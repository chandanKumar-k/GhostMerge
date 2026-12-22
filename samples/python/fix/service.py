from sales import sale
from coupons import voucher


def total(subtotal, member, coupon):
    return max(0, subtotal - sale(subtotal, member) - voucher(coupon))
