/* schema.js – Cấu trúc các bảng dữ liệu lưu trên Google Sheet (dùng chung cho app và kiểm thử).
 * Mỗi bảng trên Google Sheet có thêm 2 cột hệ thống: user_id (đầu) và updated_at (cuối).
 * Bản sao giống hệt nằm trong apps-script/Code.gs – nếu thêm cột, sửa cả hai nơi. */
(function (root) {
  const TABLES = {
    Accounts: ['id', 'name', 'asset_class', 'valuation', 'opening_balance', 'note', 'credit_limit', 'interest_rate', 'sort', 'role', 'bank_balance'],
    Categories: ['id', 'group', 'item', 'class', 'direction', 'sort', 'budget_rule', 'le_rule'],
    Transactions: ['id', 'date', 'account', 'direction', 'group', 'item', 'counterparty', 'content', 'amount', 'note', 'seq'],
    Budget: ['id', 'item', 'month', 'amount'],
    Forecast: ['id', 'item', 'month', 'amount'],
    Settings: ['id', 'value'],
    IncomePlan: ['id', 'year', 'gross_main', 'ins_pct', 'gross_side', 'bonus_main_months', 'bonus_side_months', 'dependents'],
    PlanMonthly: ['id', 'month', 'gross_manual', 'tax_method'],
    InsuranceHistory: ['id', 'from_date', 'to_date', 'gross', 'ratio'],
    InflationCoef: ['id', 'year', 'coef'],
    LongTerm: ['id', 'year', 'recovery', 'housing', 'food', 'living', 'social', 'health', 'education', 'travel', 'family', 'obligations', 'advances', 'taxes', 'other', 'big1', 'big2', 'big3'],
    Installments: ['id', 'name', 'total', 'months', 'paid_count', 'note', 'kind', 'provider', 'account', 'first_due', 'rate', 'method', 'fee_pct', 'fee_once', 'fee_monthly', 'prepay_pct', 'down_payment'],
    Instruments: ['id', 'code', 'name', 'asset_class', 'account', 'unit', 'kind', 'auto_price'],
    Prices: ['id', 'code', 'month', 'price'],
    Trades: ['id', 'date', 'code', 'side', 'qty', 'price', 'fee', 'note', 'cash_account'],
    Deposits: ['id', 'name', 'bank', 'account', 'principal', 'open_date', 'term_months', 'rate', 'payout', 'on_maturity', 'to_account', 'early_rate', 'status', 'paid_until', 'close_date', 'note'],
  };
  const NUMERIC = ['opening_balance', 'credit_limit', 'interest_rate', 'sort', 'bank_balance', 'amount', 'seq', 'year', 'gross_main', 'ins_pct', 'gross_side',
    'bonus_main_months', 'bonus_side_months', 'dependents', 'gross_manual', 'gross', 'ratio', 'coef', 'recovery', 'housing', 'food', 'living', 'social', 'health',
    'education', 'travel', 'family', 'obligations', 'advances', 'taxes', 'other', 'big1', 'big2', 'big3', 'total', 'months', 'paid_count', 'price', 'qty', 'fee', 'auto_price', 'buy', 'sell', 'principal', 'term_months', 'rate', 'early_rate', 'fee_pct', 'fee_once', 'fee_monthly', 'prepay_pct', 'down_payment'];
  const Schema = { TABLES, NUMERIC };
  if (typeof module !== 'undefined' && module.exports) module.exports = Schema;
  else root.Schema = Schema;
})(typeof self !== 'undefined' ? self : this);
