const { sale } = require("./sales");
const { voucher } = require("./coupons");

exports.total = (subtotal, member, coupon) => {
    return Math.max(0, subtotal - sale(subtotal, member) - voucher(coupon));
};
