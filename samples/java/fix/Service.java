public class Service {
    public static int total(int subtotal, boolean member, boolean coupon) {
        return Math.max(0, subtotal - Sales.sale(subtotal, member) - Coupons.voucher(coupon));
    }
}
