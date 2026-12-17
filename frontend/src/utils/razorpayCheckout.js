let checkoutScript;

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  checkoutScript ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    const fail = () => {
      clearTimeout(timeout);
      script.remove();
      checkoutScript = null;
      reject(new Error('Razorpay Checkout could not load. Please try again.'));
    };
    const timeout = setTimeout(fail, 12000);
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timeout);
      if (window.Razorpay) resolve(window.Razorpay);
      else fail();
    };
    document.head.append(script);
  });
  return checkoutScript;
}

export async function openRazorpayCheckout(order) {
  const Razorpay = await loadRazorpay();
  return new Promise(resolve => {
    const checkout = new Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'EduMind AI',
      description: order.questionCount + ' question mock test',
      theme: { color: '#173F3D' },
      handler: resolve,
      modal: { ondismiss: () => resolve(null) }
    });
    checkout.open();
  });
}
