export interface RazorpayCheckoutOrder {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  title?: string;
}

type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void };

export function loadRazorpayScript(): Promise<RazorpayCtor> {
  const w = window as Window & { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (w.Razorpay) resolve(w.Razorpay);
      else reject(new Error('Razorpay Checkout did not load.'));
    };
    script.onerror = () => reject(new Error('Could not load Razorpay Checkout.'));
    document.head.appendChild(script);
  });
}

export function openRazorpayCheckout(
  Razorpay: RazorpayCtor,
  order: RazorpayCheckoutOrder,
  onPaid: (payload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => void,
): void {
  const checkout = new Razorpay({
    key: order.keyId,
    amount: order.amount,
    currency: order.currency || 'INR',
    name: 'Palagai Stories',
    description: order.title || 'Story PDF',
    order_id: order.orderId,
    handler: onPaid,
  });
  checkout.open();
}
