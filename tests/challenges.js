const {classify}=require('../engine');
for (const [description,wanted] of [['ACH DB HLF','emi'],['salary advance recovery','other'],['loan repayment reversal','other']]) {
  console.log(description,'| expected:',wanted,'| observed:',classify(description));
}
