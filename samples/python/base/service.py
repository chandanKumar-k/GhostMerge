from sales import sale
from coupons import voucher


def total(subtotal, member, coupon):
    return subtotal - sale(subtotal, member) - voucher(coupon)
