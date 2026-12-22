public class Service {
    public static int total(int subtotal, boolean member, boolean coupon) {
        return subtotal - Sales.sale(subtotal, member) - Coupons.voucher(coupon);
    }
}
