# Hisab Vault v2.4.0

A small, offline-first payment tracker. Record date, amount, mode, recipient, notes and a Google Drive file URL. The total is calculated in integer paise and updated after every add, edit or delete. Mark payments outside the estimate with the exclusion checkbox: they still count in total paid, but not the applied amount, remaining cost or funding gap. Existing payments are included by default. Funding sources are displayed as a distinct list. Set the project name and existing Drive folder URL in Settings. Enter the estimated project cost at the top; the remaining balance automatically subtracts recorded payments. At the bottom, enter current unspent funds and named planned funding sources; the funding gap updates from the remaining balance minus both categories. Update available cash yourself when it changes, and remove amounts from planned sources when funds arrive to avoid double counting.

## Run
Serve the repository from any static HTTPS host. For local development: `python3 -m http.server 8080` and open http://localhost:8080. Add to Home Screen on iOS/Android.

## Data and backup
Payment records are saved in IndexedDB on this browser/device. No data is sent to GitHub or a backend. Drive files are linked, not copied; access relies on the user's existing Drive permissions. Links are limited to HTTPS Google Drive/Docs URLs. Settings supports password-encrypted AES-GCM backup export and restore (PBKDF2-SHA256, random salt and IV). Save the exported encrypted file in your Drive folder manually; automatic Drive backup/OAuth is not part of this deliberately small first release. Clearing browser data may erase local records. Keep your backup password safe.

## Deploy
With GitHub Pages, select the main branch and root folder, if your GitHub plan and repository visibility support Pages. Alternatively deploy these static files to a host that supports private source repositories. The hosted front end contains code only, never actual payment records. Do not commit exported backups or credentials.

## Bank loan funding
Enter the expected total bank loan in Funding plan or from the estimate dashboard. The remaining expected loan = planned loan less payments explicitly marked as funded by the bank loan. Remaining cost is unchanged until actual payments are recorded. Own funding required = remaining cost minus expected undisbursed loan; the final gap also subtracts current available funds and other planned funding. Clearly named legacy bank/home/plot/housing loan funding sources roll into the dedicated loan field, not twice. Other cash and funding sources should be manually updated when funds arrive or are spent.

## Receiving funds
Use Move to available on a planned source or the bank loan. Enter the amount actually received (whole or partial) and date; available funds rise by the same amount as planned funding falls. A dated history is retained in backup. Loan amounts deposited in your account reduce outstanding expected loan; mark a payment as directly paid by the bank only if it was paid to the recipient by the bank, not from cash already transferred to available. Available funds are still manually adjusted as you spend them.

## Interface and display
The overview shows estimated cost, progress, final funding gap and short funding summary. Payments, Funding and Settings have separate tabs. Decimal places are hidden (rounded to whole rupees) by default; they can be enabled under Settings > Display. All calculations and forms retain exact paise, and the preference is included in encrypted backups. Existing records remain unchanged.

## Funding editing
Add opens an empty single-source form. Pencil icons edit only the selected source, available balance, or bank loan. Source deletion leaves receipt history and available funds unchanged. Display uses a monochrome palette.

## Loan status and overview
Mark the loan as expected or sanctioned (with an optional date) in the loan editor. Sanction is not a payment or cash receipt; the balance stays unpaid until a payment is recorded. The overview reconciles the remaining property balance after applied payments, then subtracts pending loan, available funds and other planned funding to show the additional funding gap.

## Loan and funding reconciliation
Both overview and Funding show the full shortage calculation. The full sanctioned amount is shown independently of pending disbursement, and only the pending remainder enters the funding calculation. Direct bank payments and receipts into available funds are shown as separate deductions; existing data is preserved. Review and correct loan payments individually if they were incorrectly marked.

## Minimal presentation
The reconciliation displays only nonzero deductions; the loan card keeps the loan amount and status. No data or calculations are changed. A possible duplicate loan receipt/payment is indicated only when editing the loan.
