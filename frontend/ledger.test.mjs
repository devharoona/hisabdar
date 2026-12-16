import {test} from 'node:test'
import assert from 'node:assert/strict'
import {summary,state,remaining} from './ledger.ts'
test('separates credit, receivables, supplier accruals and net cash',()=>{
const d={invoices:[{customerId:'a',totalAmount:1000}],payments:[{customerId:'a',amount:400},{customerId:'b',amount:200}],expenses:[{amount:100}],entries:[{supplierId:'s',kind:'Bill',amount:80},{supplierId:'s',kind:'Payout',amount:30}]}
const s=summary(d)
assert.deepEqual([s.due,s.credit,s.payable,s.profit,s.cash],[600,200,50,820,470])
})

test('overdue partial and legacy receipts',()=>{
const i={id:'1',status:'Pending',dueDate:'2001-01-01',totalAmount:100}
const d={payments:[{invoiceId:'1',amount:30.01}]}
assert.equal(state(d,i),'Overdue')
assert.equal(remaining(d,i),69.99)
assert.equal(state({payments:[]},{...i,status:'Paid'}),'Reconcile')
})