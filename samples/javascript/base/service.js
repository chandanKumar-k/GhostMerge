const { sale } = require("./sales");
const { voucher } = require("./coupons");

exports.total = (subtotal, member, coupon) => {
    return subtotal - sale(subtotal, member) - voucher(coupon);
};
