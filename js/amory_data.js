/* =====================================================================
   AMORY — DATA DUMMY (BUKAN DATA PRODUKSI)
   File ini sengaja dipisah dari js/main.js dan js/data_funnel.js.
   Untuk memakai data asli (mis. Supabase)
   Catatan: salesSeries dalam juta Rupiah dan jumlahnya = revenue., ganti isi AmoryData.load()
   agar mengembalikan objek dengan bentuk yang sama.
   ===================================================================== */
(function () {
  const PERIODS = {
    "7": {
      label: "Last 7 Days",
      funnel: [8420, 5390, 1850, 940, 612],
      revenue: 722000000,
      labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
      salesSeries: [90, 98, 95, 108, 122, 135, 74],
      newCustomers: 402, returningCustomers: 210
    },
    month: {
      label: "This Month",
      funnel: [36800, 23500, 8100, 4150, 2680],
      revenue: 3162000000,
      labels: ["Week 1", "Week 2", "Week 3", "Week 4"],
      salesSeries: [720, 790, 830, 822],
      newCustomers: 1740, returningCustomers: 940
    },
    year: {
      label: "This Year",
      funnel: [412000, 262000, 91500, 46800, 30100],
      revenue: 35500000000,
      labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      salesSeries: [2250, 2380, 2560, 2700, 2830, 2960, 2900, 3040, 3200, 3380, 3600, 3700],
      newCustomers: 19400, returningCustomers: 10700
    }
  };

  const FUNNEL_STAGES = ["Visitors", "Product Views", "Add to Cart", "Checkout", "Purchase"];

  /* share = porsi dari total; bentuk jumlah pasti dihitung di amory.js */
  const PRODUCTS = [
    { id: "oud", name: "Amory Oud", note: "Smoky oud & amber", color: "#5A3E2B", views: 0.27, cart: 0.22, orders: 0.24, price: 1450000 },
    { id: "bloom", name: "Amory Bloom", note: "Peony & white musk", color: "#C9A0A0", views: 0.24, cart: 0.26, orders: 0.27, price: 980000 },
    { id: "noir", name: "Amory Noir", note: "Black vanilla & leather", color: "#292722", views: 0.19, cart: 0.20, orders: 0.19, price: 1650000 },
    { id: "velvet", name: "Amory Velvet", note: "Rose, suede & sandalwood", color: "#8C4B5A", views: 0.17, cart: 0.18, orders: 0.17, price: 1250000 },
    { id: "essence", name: "Amory Essence", note: "Citrus, neroli & cedar", color: "#B69A69", views: 0.13, cart: 0.14, orders: 0.13, price: 790000 }
  ];

  /* share kunjungan & konversi relatif per channel */
  const CHANNELS = [
    { name: "Instagram", visitors: 0.34, convFactor: 1.15, aov: 1.04 },
    { name: "TikTok", visitors: 0.22, convFactor: 0.80, aov: 0.82 },
    { name: "Google Ads", visitors: 0.19, convFactor: 1.05, aov: 1.00 },
    { name: "Direct Website", visitors: 0.15, convFactor: 1.25, aov: 1.15 },
    { name: "Referral", visitors: 0.10, convFactor: 0.95, aov: 0.99 }
  ];

  const CUSTOMER = {
    repeatRate: { "7": 18.4, month: 21.7, year: 27.3 },
    behavior: [
      { label: "1 order", share: 0.64 },
      { label: "2 orders", share: 0.22 },
      { label: "3–4 orders", share: 0.10 },
      { label: "5+ orders", share: 0.04 }
    ],
    categories: [
      { label: "Full bottle", share: 0.58 },
      { label: "Discovery set", share: 0.24 },
      { label: "Gift set", share: 0.18 }
    ]
  };

  window.AmoryData = {
    isDummy: true,
    PERIODS: PERIODS,
    FUNNEL_STAGES: FUNNEL_STAGES,
    PRODUCTS: PRODUCTS,
    CHANNELS: CHANNELS,
    CUSTOMER: CUSTOMER,
    /* Titik ganti ke data asli di masa depan. */
    load: function () { return Promise.resolve(this); }
  };
})();
