const cases = [
  {
    "id": "LD-101",
    "slip": "Payslip | LD-101\nPeriod | 2026-11\nEmployer | Demo Works 1\nNet pay | 60000",
    "statement": "Statement | LD-101\nPeriod | 2026-11\nOpening balance | 18000\nDay | Narration | Signed INR\n2 | Payroll credit | 60000\n3 | Card purchase | -9200\n3 | Loan instalment | -4000",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-102",
    "slip": "Payslip | LD-102\nPeriod | 2026-11\nEmployer | Demo Works 2\nNet pay | 22000",
    "statement": "Statement | LD-102\nPeriod | 2026-11\nOpening balance | 9000\nDay | Narration | Signed INR\n2 | Payroll credit | 22000\n3 | Card purchase | -9200",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-103",
    "slip": "Payslip | LD-103\nPeriod | 2026-11\nEmployer | Demo Works 3\nNet pay | 45000",
    "statement": "Statement | LD-103\nPeriod | 2026-11\nOpening balance | 12000\nDay | Narration | Signed INR\n2 | Payroll credit | 45000\n3 | Card purchase | -9200\n3 | Loan instalment | -18000",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-104",
    "slip": "Payslip | LD-104\nPeriod | 2026-11\nEmployer | Demo Works 4\nNet pay | 52000",
    "statement": "Statement | LD-104\nPeriod | 2026-11\nOpening balance | 15000\nDay | Narration | Signed INR\n2 | Payroll credit | 52000\n3 | Card purchase | -9200\n3 | Loan instalment | -5000\n12 | Mandate returned | 0",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-105",
    "slip": "Payslip | LD-105\nPeriod | 2026-11\nEmployer | Demo Works 5\nNet pay | 55000",
    "statement": "Statement | LD-105\nPeriod | 2026-11\nOpening balance | 17000\nDay | Narration | Signed INR\n2 | Payroll credit | 55000\n3 | Card purchase | -9200\n3 | Loan instalment | -3500\n12 | Mandate returned | 0\n13 | Mandate returned | 0",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-106",
    "slip": "Payslip | LD-106\nPeriod | 2026-11\nEmployer | Demo Works 6\nNet pay | 62000",
    "statement": "Statement | LD-106\nPeriod | 2026-11\nOpening balance | 12000\nDay | Narration | Signed INR\n2 | Payroll credit | 48000\n3 | Card purchase | -9200\n3 | Loan instalment | -3500",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-107",
    "slip": "Payslip | LD-107\nPeriod | 2026-11\nEmployer | Demo Works 7\nNet pay | 40000",
    "statement": "Statement | LD-107\nPeriod | 2026-11\nOpening balance | 200\nDay | Narration | Signed INR\n28 | Payroll credit | 40000\n29 | Card purchase | -37400\n29 | Loan instalment | -2500",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-108",
    "slip": "",
    "statement": "Statement | LD-108\nPeriod | 2026-11\nOpening balance | 13000\nDay | Narration | Signed INR\n2 | Payroll credit | 56000\n3 | Card purchase | -9200\n3 | Loan instalment | -4000",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-109",
    "slip": "Payslip | LD-109\nPeriod | 2026-11\nEmployer | Demo Works 9\nNet pay | 58000",
    "statement": "Statement | LD-109\nPeriod | 2026-11\nOpening balance | 18000\nDay | Narration | Signed INR\n2 | Payroll credit | 58000\n3 | Card purchase | -9200\n3 | Loan instalment | -6000\n16 | Travel reimbursement | 8500",
    "amount": 200000,
    "rate": 12,
    "months": 24
  },
  {
    "id": "LD-110",
    "slip": "Payslip | LD-110\nPeriod | 2026-11\nEmployer | Demo Works 10\nNet pay | 61000",
    "statement": "Statement | LD-110\nPeriod | 2026-11\nOpening balance | 18000\nDay | Narration | Signed INR\n2 | Payroll credit | 61000\n3 | Card purchase | -9200\n3 | Loan instalment | -4000\n17 | XQF 309 | -2700",
    "amount": 200000,
    "rate": 12,
    "months": 24
  }
];
if (typeof module !== 'undefined') module.exports = cases;
