public class Sales {
    public static int sale(int subtotal, boolean member) {
        return member ? subtotal * 60 / 100 : 0;
    }
}
