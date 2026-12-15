export type SupportAnswer = { text: string; href: string; label: string };

const topics: { match: RegExp; answer: SupportAnswer }[] = [
  {
    match: /\b(return\w*|exchange\w*|refund\w*)\b/,
    answer: {
      text: 'Return and exchange eligibility depends on the market and product. Keep your order reference and contact support to request a return or a size or colour exchange.',
      href: '/shipping-returns',
      label: 'Shipping and returns',
    },
  },
  {
    match: /\b(track\w*|order\s+(status|history)|my orders?|where is my (order|parcel|package))\b/,
    answer: {
      text: 'Open Orders to view your order history and available status details. For tracking information you cannot find there, give your order reference to Veyora support.',
      href: '/orders',
      label: 'View orders',
    },
  },
  {
    match: /\b(ship\w*|deliver\w*|courier|duties|customs|international\w*)\b/,
    answer: {
      text: 'Orders ship from Lahore. Delivery options depend on your address. For international orders, import duties and taxes may be collected separately.',
      href: '/shipping-returns',
      label: 'Delivery information',
    },
  },
  {
    match: /\b(size guide|size chart|sizing|measurements?|what size|which size|fit me)\b/,
    answer: {
      text: 'Open the size guide on the product page and compare its garment measurements with a piece that fits you.',
      href: '/faq',
      label: 'Sizing FAQ',
    },
  },
  {
    match: /\b(cancel\w*|change my order|wrong item|damaged item)\b/,
    answer: {
      text: 'For a cancellation or a problem with an existing order, contact Veyora support with your order reference.',
      href: '/contact',
      label: 'Contact support',
    },
  },
  {
    match: /\b(payment\w*|checkout|pay|cash|card)\b/,
    answer: {
      text: 'Checkout shows the payment and delivery options available for your market and address before you place an order.',
      href: '/checkout',
      label: 'Go to checkout',
    },
  },
  {
    match: /\b(market\w*|currency|currencies|exchange rate|price difference)\b/,
    answer: {
      text: 'Veyora uses a separate price list for each market and currency. Availability can vary by size and market.',
      href: '/shop',
      label: 'Shop by market',
    },
  },
  {
    match: /\b(reset\w*|forgot\w*|lost)\b.*\bpassword\b/,
    answer: {
      text: 'Use the password reset page to request a reset link for your account email.',
      href: '/forgot-password',
      label: 'Reset your password',
    },
  },
  {
    match: /\b(mfa|2fa|two.factor|sessions?|password)\b/,
    answer: {
      text: 'In Profile, use Security to change your password, review active sessions, or manage two-factor authentication.',
      href: '/account/profile',
      label: 'Open Profile',
    },
  },
  {
    match: /\b(verify|verification)\b.*\b(email|account)\b/,
    answer: {
      text: 'Open email verification to request a link for your account email.',
      href: '/verify-email',
      label: 'Verify your email',
    },
  },
  {
    match: /\b(address\s+book|saved address\w*|my address\w*|change (my |the )?address)\b/,
    answer: {
      text: 'Use Addresses in your account to manage the delivery addresses you save for checkout.',
      href: '/account/addresses',
      label: 'Open Addresses',
    },
  },
  {
    match: /\b(wishlist|saved items|favorites|favourites)\b/,
    answer: {
      text: 'Select Save to wishlist on a product page. You can review saved pieces from the heart icon or My account.',
      href: '/wishlist',
      label: 'Open Wishlist',
    },
  },
  {
    match: /\b(bag|cart|basket)\b/,
    answer: {
      text: 'Open the shopping bag to review your items and quantities before checkout.',
      href: '/cart',
      label: 'Open your bag',
    },
  },
  {
    match: /\b(privacy|private|personal data|personal information)\b/,
    answer: {
      text: 'See the Privacy page for how Veyora uses account information and where to ask questions about your data.',
      href: '/privacy',
      label: 'Read the privacy page',
    },
  },
  {
    match: /\b(contact\w*|support|speak to|talk to a human)\b/,
    answer: {
      text: 'The Contact page lists Veyora’s support email for sizing, products, and order questions.',
      href: '/contact',
      label: 'Contact Veyora',
    },
  },
  {
    match: /\b(account|profile|sign[ -]?in|log[ -]?in|sign[ -]?up|register)\b/,
    answer: {
      text: 'My account brings together your profile, orders, addresses and wishlist. Profile also includes your security settings.',
      href: '/account',
      label: 'Open My account',
    },
  },
  {
    match: /\b(about veyora|brand story|who (are you|is veyora)|what is veyora)\b/,
    answer: {
      text: 'Explore the Veyora brand story and its approach to everyday fashion.',
      href: '/about',
      label: 'About Veyora',
    },
  },
];

const garment =
  /\b(shirts?|tops?|pants|jeans|trousers|shorts|dresses?|skirts?|suits?|coats?|jackets?|shoes?|bags?|skirts?|fleece|oxford|knitwear|accessories|sweaters?|hoodies|sandals?|t-shirts?)\b/;

export function answerVeyoraQuestion(input: string): SupportAnswer[] {
  const question = input.trim().toLowerCase().slice(0, 280);
  // Private account data stays in the authenticated pages and is never looked up by chat.
  if (
    /\b(password|one.time code|card number|api key)\s*[:=]/.test(question) ||
    /[\w.+-]+@[\w.-]+\.[a-z]{2,}/.test(question)
  )
    return [
      {
        text: 'For your privacy, use the secure account pages for personal details and never enter passwords or payment information in chat.',
        href: '/account',
        label: 'Open My account',
      },
    ];

  if (
    garment.test(question) &&
    !/\b(return\w*|exchange\w*|refund\w*|order\w*|size guide|size chart|measurements?)\b/.test(
      question,
    )
  ) {
    const query = question
      .replace(/[^a-z0-9 -]/g, ' ')
      .split(/\s+/)
      .filter(
        (word) =>
          word &&
          !/^(can|do|does|i|you|have|show|me|find|looking|for|a|an|the|please|sell|some|any|where|what|is|are|veyora|price|prices|available|in|stock|cost|much|how|buy)$/.test(
            word,
          ),
      )
      .join(' ');
    return [
      {
        text: 'Search the live catalogue for matching products. Product pages show the current market price and available sizes and colours.',
        href: '/shop?q=' + encodeURIComponent(query),
        label: 'Search the catalogue',
      },
    ];
  }
  const answers = topics.filter(({ match }) => match.test(question)).map(({ answer }) => answer);
  if (answers.length) return answers.slice(0, 3);
  return [
    {
      text: 'I don’t have a verified answer for that question. Veyora support can help with anything beyond the topics covered here.',
      href: '/contact',
      label: 'Contact support',
    },
  ];
}
