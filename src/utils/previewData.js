// Dummy dataset shown to guests using "Coba tanpa daftar" (preview mode).
// Nothing built from this is ever persisted — see App.js handlePreviewStart.
function monthStr(offset = 0) {
  const d = new Date();
  d.setMonth(d.getMonth() + offset);
  return d.toISOString().slice(0, 7);
}

function daysAgo(n) {
  return Date.now() - n * 24 * 60 * 60 * 1000;
}

export function getPreviewData() {
  const curMonth = monthStr(0);
  const today = new Date().toISOString().slice(0, 10);

  const assets = [
    { id: "prev-a1", classKey: "cash", name: "Deposito BCA", valueIDR: 45000000, sourceAmount: 45000000, sourceCurrency: "IDR" },
    { id: "prev-a2", classKey: "bond", name: "Obligasi ORI024", valueIDR: 20000000, sourceAmount: 20000000, sourceCurrency: "IDR" },
    { id: "prev-a3", classKey: "equity", name: "Reksa Dana Saham Growth", valueIDR: 32000000, sourceAmount: 32000000, sourceCurrency: "IDR" },
    { id: "prev-a4", classKey: "crypto", name: "Bitcoin", valueIDR: 18500000, coinId: "bitcoin", quantity: 0.006, pricePerCoin: 3083333, pricePerCoinCurrency: "IDR" },
    { id: "prev-a5", classKey: "mixed", name: "Emas Antam 25gr", valueIDR: 21000000, metalType: "gold", gramWeight: 25, pricePerGram: 840000, pricePerGramCurrency: "IDR", metalLabel: "Emas" },
    { id: "prev-a6", classKey: "property", name: "Apartemen Kalibata", valueIDR: 850000000, sourceAmount: 850000000, sourceCurrency: "IDR" },
  ];

  const debts = [
    { id: "prev-d1", category: "konsumtif", key: "kpr", name: "KPR Apartemen Kalibata", outstanding: "420000000", interestRate: "8.5", tanggal_outstanding: today, notes: "" },
    { id: "prev-d2", category: "konsumtif", key: "cc", name: "Kartu Kredit BCA Visa", outstanding: "6500000", interestRate: "27", tanggal_outstanding: today, notes: "" },
  ];

  const goals = [
    { id: "prev-g1", name: "Dana Darurat", target: 60000000, years: 1, currency: "IDR", allocations: {} },
    { id: "prev-g2", name: "DP Rumah Kedua", target: 300000000, years: 4, currency: "IDR", allocations: {} },
  ];

  const insurances = [
    { id: "prev-ins1", name: "Asuransi Jiwa Prudential", type: "life", company: "Prudential", premium: "500000", premiumFreq: "monthly", coverage: "1000000000", startDate: "", endDate: "", notes: "" },
  ];

  const ajWallets = [
    { id: "prev-w1", name: "BCA Utama", type: "Bank", icon: "🏦", color: "#5b9cf6", initialBalance: 8500000, createdAt: new Date(daysAgo(60)).toISOString() },
    { id: "prev-w2", name: "GoPay", type: "E-Wallet", icon: "📱", color: "#3ecf8e", initialBalance: 750000, createdAt: new Date(daysAgo(60)).toISOString() },
  ];

  const ajTransactions = [
    { id: "prev-t1", date: curMonth + "-01", type: "income", category: "Gaji", amount: 15000000, walletId: "prev-w1", description: "Gaji bulanan" },
    { id: "prev-t2", date: curMonth + "-03", type: "expense", category: "Makanan", amount: 850000, walletId: "prev-w2", description: "Belanja bulanan" },
    { id: "prev-t3", date: curMonth + "-05", type: "expense", category: "Transportasi", amount: 400000, walletId: "prev-w1", description: "Bensin & tol" },
    { id: "prev-t4", date: curMonth + "-08", type: "expense", category: "Hiburan", amount: 300000, walletId: "prev-w2", description: "Nonton & makan di luar" },
    { id: "prev-t5", date: curMonth + "-10", type: "debt_payment", category: "Kartu Kredit BCA Visa", amount: 1200000, walletId: "prev-w1", debtId: "prev-d2", description: "Bayar tagihan CC" },
  ];

  const ajBudgets = [
    { id: "prev-b1", category: "Kebutuhan", limit: 7500000, month: curMonth, area: "kebutuhan", is_set: true },
    { id: "prev-b2", category: "Keinginan", limit: 4500000, month: curMonth, area: "keinginan", is_set: true },
    { id: "prev-b3", category: "Investasi/Saving", limit: 3000000, month: curMonth, area: "investasi", is_set: true },
  ];

  const networthSnapshots = [5, 4, 3, 2, 1, 0].map((m, i) => ({
    ts: daysAgo(m * 30),
    val: 480000000 + i * 16000000,
  }));

  return {
    assets,
    debts,
    goals,
    riskProfile: "growth",
    settings: {
      language: "id",
      notifications: true,
      userName: "Tamu",
      modules: { realAssets: true },
      moneyFormat: "abbreviated",
    },
    activeIncomes: [],
    insurances,
    recurringItems: [],
    monthlyExpense: "9500000",
    monthlyFixedIncome: "15000000",
    ajWallets,
    ajTransactions,
    ajBudgets,
    networthSnapshots,
    pulseCredits: 5,
  };
}
