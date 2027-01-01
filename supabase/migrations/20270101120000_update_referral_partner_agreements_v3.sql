-- Snapshot the approved v3 individual and business referral partner agreements.
-- Public agreement RPCs read the active row; new applicants must accept this exact text.
begin;
update public.referral_agreement_versions set is_active=false where is_active=true;
insert into public.referral_agreement_versions(version,title,body,is_active) values ('2027-01-01-v3','Anaxx Commerce Referral Partner Agreement','ANAXX COMMERCE — INDIVIDUAL REFERRAL PARTNER AGREEMENT

Version: 2027-01-01-v3

CONTRACTING PARTY
Anaxx Commerce is a trading name used by Celestine Churchill Ebiriene, an individual operating in Nigeria. Anaxx Commerce is not a separate incorporated legal person. The contracting party under this agreement is Celestine Churchill Ebiriene, trading as Anaxx Commerce (“Anaxx”). References to “Anaxx Commerce”, “Anaxx”, “we” or “us” mean that individual trading under this name.

1. PURPOSE AND INDEPENDENT STATUS
This agreement governs participation in the Anaxx Commerce Individual Referral Programme. An individual partner introduces prospective business clients to Anaxx and may earn commission on eligible projects. The partner acts independently and is not an employee, agent, reseller, franchisee or legal representative of Anaxx. The partner has no authority to bind Anaxx.

2. PARTNER RESPONSIBILITIES
The partner must provide accurate information, make genuine introductions, obtain the business contact’s permission before sharing their personal or business contact details, and communicate honestly about Anaxx. The partner must not guarantee results, quote unauthorised prices, promise delivery dates, negotiate client contracts, collect client funds or represent that they can bind Anaxx.

3. ANAXX RESPONSIBILITIES
Anaxx handles prospect contact, consultation, project scope, pricing, client agreements, invoicing, payment collection, project delivery and client support. Anaxx may accept or decline a prospect and independently determines whether a project proceeds.

4. ELIGIBLE REFERRALS AND ATTRIBUTION
A referral must be a genuine new prospect submitted through the partner’s private portal while the partner is active. It must not be an existing client, duplicate, active prospect or a business already in substantive sales discussions with Anaxx. Anaxx will assess attribution in good faith using its dated programme and communication records and may ask for reasonable supporting information. The portal will show whether a referral has been received, accepted, declined or converted; acceptance and its date establish the attribution record. Submission does not guarantee acceptance, conversion or commission.

An accepted referral remains attributed to the partner while genuine sales discussions or an active project opportunity continue. Anaxx may close an accepted referral if the prospect declines, chooses another provider, becomes ineligible, or there has been no meaningful response or progress for 90 consecutive calendar days despite reasonable follow-up. Where practicable, Anaxx will give the partner notice through the portal or the partner’s registered contact channel before closing an inactive referral. A closed referral does not earn commission on a later, unrelated approach unless Anaxx accepts it again in writing.

5. COMMISSION RATE
The standard commission rate is 20% of eligible project revenue. The 30% founding-partner rate applies to the first ten genuine individual partners approved under the founding allocation and is confirmed in the partner’s approval record. Existing test records do not count towards that allocation. The partner’s approval notice and private portal display the actual rate and, where applicable, founding status. A founding rate remains attached to the partner while the partner remains active and in good standing.

Commission is one-time for each eligible project; it is not recurring on unrelated future work or renewals unless Anaxx expressly confirms otherwise in writing. The rate recorded when Anaxx accepts a referral applies to that referral. Anaxx may correct a demonstrable clerical or data-entry error, but must explain the evidence and calculation to the partner. A correction that would reduce the recorded rate must be notified before the client enters a binding project agreement; the partner may raise a dispute under section 12. A rate may not be changed merely because the project value or expected commission later proves inconvenient.

6. WHEN COMMISSION BECOMES ELIGIBLE
Commission becomes eligible only after the referred client has converted and Anaxx has received and verified the client’s full agreed project fee. Partial payments do not qualify. Commission is calculated on eligible project revenue actually received and retained by Anaxx, excluding applicable taxes collected for government, refunds, chargebacks and separately identifiable third-party pass-through expenses. Commission is not earned on unpaid balances or cancelled work for which Anaxx has not retained the fee.

An amount is “available approved commission” only when the partner portal records it as approved and available for payout. The portal’s referral and commission records are the primary programme record; the partner may request an explanation or correction under section 12.

7. PAYOUT REQUESTS
There is no minimum payout amount. A partner may request any available approved commission through the private portal after registering the required payout details. Each request is subject to identity, payment-detail and commission verification. The portal will show the request status; submission does not mean that a transfer has been made. No fixed payout completion period is promised under this individual programme agreement. Anaxx will communicate a material issue affecting a request and will process a complete, verified request within a reasonable operational period. The partner is responsible for accurate payout details and applicable recipient-side taxes or charges. Only actual transfer charges disclosed to the partner may be deducted; no undisclosed Anaxx surcharge will be added.

8. NO AUTHORITY TO COLLECT CLIENT MONEY
The partner must not collect client payments on behalf of Anaxx or ask a client to pay into a personal account. Client payments must be made using payment instructions issued directly by Anaxx.

9. CONFIDENTIALITY AND DATA HANDLING
The partner must protect non-public client, pricing and programme information. Personal data may be submitted only with the data subject’s permission or another lawful basis. It must not be sold, disclosed without authority, reused for unrelated marketing or retained longer than reasonably necessary. The partner must promptly notify Anaxx of a suspected data incident involving referral information.

10. REFUNDS, CHARGEBACKS AND COMMISSION RECOVERY
If a client receives a full refund or a payment is finally reversed before the related commission is paid, the corresponding unpaid commission is cancelled. A partial refund or reversal results in a proportional recalculation. If a refund or chargeback is confirmed after commission has been paid, Anaxx may recover only the commission overpaid because of that refund or reversal. The recovery period is 12 months from the date the refund or chargeback is finally confirmed, settled or otherwise established—not the date it is first reported or provisionally opened.

Any recovery must be supported by a written explanation identifying the affected project/payment, the confirmed refund or reversal, and the calculation. The normal recovery method is an offset against the partner’s future unpaid commission in the same currency. No cross-currency offset or unexplained deduction is permitted. After the 12-month period, ordinary refund-related recovery will not be pursued, except where the overpayment resulted from the partner’s fraud, deliberate concealment or intentional misrepresentation, or where applicable law requires otherwise. Ordinary client dissatisfaction alone does not cancel commission already earned; the underlying payment or refund position must be established.

11. CONDUCT, GOOD STANDING, SUSPENSION AND TERMINATION
Participation is non-exclusive. “Good standing” means that the partner is not subject to an established, unresolved material breach of this agreement, including fraud, deliberate misrepresentation, unauthorised collection of client money, misuse of personal data, or repeated deceptive or unlawful promotion. A mere allegation is not a finding of misconduct.

Partners must not spam, harass, mislead or make unlawful or deceptive claims. A partner may stop participating by notifying Anaxx through the Partner Relations contact channel shown on the official programme page or in the portal. Anaxx may temporarily suspend new referrals or portal access where reasonably necessary to investigate credible evidence of fraud, material breach, misleading claims, unauthorised promises, privacy violations or misuse of referral links. Anaxx will explain the reason and review the matter within a reasonable period. Either party may terminate participation by written notice.

Suspension or termination does not automatically cancel properly attributed historical referrals or commission already earned. Unpaid commission may be held only to the extent reasonably necessary to verify a specific disputed transaction, refund, chargeback or credible allegation of fraud or material breach. Anaxx will communicate the reason and review status; an investigation must not be used to withhold undisputed commission indefinitely. Any final adjustment must be documented under section 10.

12. RECORDS, QUESTIONS AND DISPUTES
The programme records applications, agreement acceptance, referrals, attribution decisions, payment verification, commission decisions and payouts. A partner who disputes attribution, a commission calculation, a recovery or a payout decision should contact Partner Relations through the contact channel shown on the official programme page or in the private portal, identify the relevant referral or transaction, and explain the issue within 30 calendar days after the relevant decision or statement is made available. Anaxx will acknowledge the issue and review the relevant records, normally providing a reasoned response within 15 working days; if more time is reasonably required, Anaxx will explain why and provide an update. The parties will first attempt to resolve a dispute in good faith. These administrative timeframes do not remove any rights or legal limitation periods that cannot lawfully be excluded.

13. PRIVATE PORTAL
Approved partners receive access to a private, access-controlled partner portal for submitting introductions, viewing referral progress, registering payout details and reviewing available commission and payout history. Portal access credentials and private links must not be shared. Anaxx may revoke or replace access credentials for security, termination or misuse, while retaining the partner’s underlying programme records.

14. AGREEMENT CHANGES
Material changes will be issued under a new agreement version and apply prospectively. Anaxx may require a partner to review and accept a new version before continuing to submit referrals. The accepted version, timestamp and electronic acceptance signature are retained with the application record. A change will not retrospectively reduce commission already earned or the rate attached to an accepted referral, except for a documented correction under section 5 or an adjustment expressly permitted by section 10.

15. GOVERNING LAW AND DISPUTE RESOLUTION
This agreement is governed by the laws of the Federal Republic of Nigeria. The parties will first attempt to resolve disputes in good faith through the process in section 12. If unresolved, either party may bring the matter before a court of competent jurisdiction in Nigeria. Nothing in this section limits mandatory rights or remedies under applicable law.

16. ACCEPTANCE
By typing their full legal name as an electronic acceptance signature, checking the agreement consent and submitting the application, the applicant confirms that they have read, understood and agreed to this agreement. Acceptance does not guarantee application approval or appointment as a partner.',true)
on conflict (version) do update set title=excluded.title, body=excluded.body, is_active=true;
update public.business_partner_agreement_versions set is_active=false where is_active=true;
insert into public.business_partner_agreement_versions(version,title,body,is_active) values ('2027-01-01-business-v3','Anaxx Commerce Business Referral Partner Agreement','ANAXX COMMERCE — BUSINESS REFERRAL PARTNER AGREEMENT

Version: 2027-01-01-business-v3

CONTRACTING PARTY
Anaxx Commerce is a trading name used by Celestine Churchill Ebiriene, an individual operating in Nigeria. Anaxx Commerce is not a separate incorporated legal person. The contracting party under this agreement is Celestine Churchill Ebiriene, trading as Anaxx Commerce (“Anaxx”). References to “Anaxx Commerce”, “Anaxx”, “we” or “us” mean that individual trading under this name.

1. PURPOSE AND PARTNER STATUS
This agreement governs participation by an approved business, agency, organisation or other legitimate operating entity in the Anaxx Commerce Business Referral Partner Programme. The partner introduces prospective business clients and may earn commission on eligible projects. The partner is independent and is not an employee, agent, reseller, franchisee or legal representative of Anaxx. The partner has no authority to bind Anaxx. The person accepting for the partner confirms that they are authorised to do so.

2. PARTNER RESPONSIBILITIES
The partner must provide accurate business and contact information, make genuine introductions, obtain the business contact’s permission before sharing their details, and communicate honestly. The partner must not guarantee results, quote unauthorised prices, promise delivery dates, negotiate contracts, collect client funds or represent that it can bind Anaxx.

3. ANAXX RESPONSIBILITIES
Anaxx handles prospect contact, consultation, scope, pricing, client agreements, invoicing, payment collection, project delivery and client support. Anaxx may accept or decline any prospect and independently determines whether a project proceeds.

4. ELIGIBLE REFERRALS AND ATTRIBUTION
A referral must be a genuine new prospect submitted through the partner’s private portal while the partner is active and must not be an existing client, duplicate, active prospect or business already in substantive sales discussions with Anaxx. Anaxx will assess attribution in good faith using dated programme and communication records and may request reasonable supporting information. The portal will show whether a referral has been received, accepted, declined or converted. Acceptance is effective when Anaxx records the acceptance timestamp and makes the decision visible in the partner portal or sends written confirmation to the partner; that timestamp starts the 90-calendar-day initial attribution window.

The referred client must enter a qualifying project relationship within those 90 calendar days for the referral to remain eligible, unless Anaxx confirms an extension in writing before expiry. A qualifying project relationship means that the client has accepted a written project proposal or agreement, or has paid a project deposit, within the attribution window. If neither occurs, attribution expires unless extended in writing. Submission or acceptance does not guarantee conversion or commission.

5. COMMISSION RATES AND TIERS
The standard business partner commission rate is 25% of eligible project revenue. The first ten genuine business partners approved under the founding allocation receive a 30% founding rate, subject to the programme’s allocation rules. The founding rate remains attached to the partner while the partner remains active and in good standing. Strategic partner rates of up to 35% are available only where Anaxx makes a written strategic-partner offer and both parties accept the specific fixed rate and any stated scope or review conditions in writing. No partner is entitled to a strategic rate merely by applying or referring a client.

The partner’s approval notice and private portal record the assigned tier and rate. The rate recorded when Anaxx accepts a referral applies to that referral and to qualifying additional projects under section 7. Anaxx may correct a demonstrable clerical or data-entry error, but must explain the evidence and calculation. A correction that would reduce the recorded rate must be notified before the client enters a binding project agreement; the partner may dispute it under section 13. A rate may not be changed merely because the project value or expected commission later proves inconvenient.

6. COMMISSION BASIS AND EARNING
Commission is calculated on eligible project revenue actually received and retained by Anaxx, excluding applicable taxes collected for government, refunds, chargebacks and separately identifiable third-party pass-through expenses. Commission becomes eligible only after Anaxx has received and verified the client’s full agreed project fee for the relevant project. Partial payments do not qualify. Each project is recorded and assessed separately. The partner portal and issued commission statement will show the recorded basis and calculation. An amount is payable only when approved and included in an issued commission statement.

7. ADDITIONAL PROJECTS FROM AN INTRODUCED CLIENT
Additional eligible projects from a client introduced by the partner qualify where the additional project is agreed within 12 months after Anaxx accepted the original referral, provided the original referral was accepted and converted within its initial attribution window. “Agreed” means that the client accepts a written project proposal or agreement, or pays a deposit, within that 12-month period. The same fixed commission rate applicable to the original accepted referral applies. Each additional project must be recorded separately and its full project fee received and verified before commission becomes eligible. This provision does not create recurring commission on unrelated clients, automatic renewals or work outside the stated window.

8. STATEMENTS AND PAYOUTS
Anaxx issues a commission statement before a partner requests payout. There is no minimum payout amount; a partner may request the first available issued commission statement. A complete payout request requires a registered and usable payout profile and is subject to verification. Anaxx’s target is to complete a valid, fully verified payout request within 10 working days. Working days are Monday to Friday; public holidays and delays caused by incomplete or incorrect partner details, payment providers or banking institutions may affect the actual transfer date. Anaxx will communicate a material delay and its reason. Only actual, disclosed transfer charges may be deducted; no additional Anaxx surcharge applies. The partner remains responsible for recipient-side taxes.

9. REFUNDS, REVERSALS AND COMMISSION RECOVERY
If a client receives a full refund or a payment is finally reversed before the related commission is paid, the corresponding unpaid commission is cancelled. A partial refund or reversal results in a proportional recalculation. If a refund or chargeback is confirmed after commission has been paid, Anaxx may recover only the commission overpaid because of that refund or reversal. The recovery period is 12 months from the date the refund or chargeback is finally confirmed, settled or otherwise established—not the date it is first reported or provisionally opened.

Any recovery must be supported by a written explanation identifying the affected project/payment, the confirmed refund or reversal, and the calculation. The normal recovery method is an offset against the partner’s future unpaid commission in the same currency. No cross-currency offset or unexplained deduction is permitted. After the 12-month period, ordinary refund-related recovery will not be pursued, except where the overpayment resulted from the partner’s fraud, deliberate concealment or intentional misrepresentation, or where applicable law requires otherwise. Ordinary client dissatisfaction alone does not cancel commission already earned; the underlying payment or refund position must be established.

10. CLIENT RELATIONSHIP AND PAYMENT AUTHORITY
Anaxx retains control of consultation, contracting, billing, project delivery and client support. The partner must not collect client funds, redirect payments or represent that it can bind Anaxx. Client payments must be made directly using instructions issued by Anaxx.

11. CONFIDENTIALITY AND DATA HANDLING
The partner must protect non-public client, pricing and programme information. Personal data may be submitted only with the data subject’s permission or another lawful basis and must not be sold, disclosed without authority, reused for unrelated marketing or retained longer than reasonably necessary. The partner must promptly notify Anaxx of a suspected data incident involving referral information.

12. NON-EXCLUSIVITY, GOOD STANDING, CONDUCT AND TERMINATION
Participation is non-exclusive and does not create employment, agency or franchise status. “Good standing” means that the partner is not subject to an established, unresolved material breach of this agreement, including fraud, deliberate misrepresentation, unauthorised collection of client money, misuse of personal data, or repeated deceptive or unlawful promotion. A mere allegation is not a finding of misconduct.

Partners must not spam, harass, mislead or make unlawful or deceptive claims. Either party may end participation by written notice through the registered business or partner contact channel. Anaxx may temporarily suspend new referrals or portal access where reasonably necessary to investigate credible evidence of fraud, material breach, misleading conduct, privacy violations or misuse of referrals. Anaxx will explain the reason and review the matter within a reasonable period. Termination does not automatically cancel properly attributed historical referrals, commission already earned or outstanding obligations, subject to documented refunds, reversals and legitimate adjustments.

Unpaid commission may be held only to the extent reasonably necessary to verify a specific disputed transaction, refund, chargeback or credible allegation of fraud or material breach. Anaxx will communicate the reason and review status; an investigation must not be used to withhold undisputed commission indefinitely. Any final adjustment must be documented under section 9.

13. RECORDS, QUESTIONS AND DISPUTES
The partner dashboard and Anaxx administration records track applications, agreement acceptance, referrals, project records, payment verification, commission statements, adjustments and payouts. A partner disputing attribution, a calculation, an adjustment or a payout should notify Anaxx through the Partner Relations contact channel shown on the official programme page or in the private portal, identify the relevant record, and explain the issue within 30 calendar days after the relevant decision or statement is made available. Anaxx will acknowledge the issue and review the relevant records, normally providing a reasoned response within 15 working days; if more time is reasonably required, Anaxx will explain why and provide an update. The parties will first attempt to resolve disputes in good faith. These administrative timeframes do not remove any rights or legal limitation periods that cannot lawfully be excluded.

14. PRIVATE PORTAL
Approved business partners receive access to a private, access-controlled partner portal for submitting introductions, viewing referral progress, reviewing commission statements and adjustments, registering payout details and tracking payout requests and history. Portal access credentials and private links must not be shared. Anaxx may revoke or replace access credentials for security, termination or misuse, while retaining the partner’s underlying programme records.

15. AGREEMENT CHANGES
Material changes will be issued under a new agreement version and apply prospectively. Anaxx may require the partner to review and accept a new version before continued portal use. The accepted version, timestamp and electronic acceptance signature are retained with the application record. A change will not retrospectively reduce commission already earned or the rate attached to an accepted referral, except for a documented correction under section 5 or an adjustment expressly permitted by section 9.

16. GOVERNING LAW AND DISPUTE RESOLUTION
This agreement is governed by the laws of the Federal Republic of Nigeria. The parties will first attempt to resolve disputes in good faith through the process in section 13. If unresolved, either party may bring the matter before a court of competent jurisdiction in Nigeria. Nothing in this section limits mandatory rights or remedies under applicable law.

17. ACCEPTANCE
The applicant confirms acceptance by typing the authorised contact person’s full legal name as an electronic acceptance signature, checking the agreement consent and submitting the application. The person submitting confirms that they are authorised to accept on behalf of the applying business or organisation. Acceptance does not guarantee approval or appointment.',true)
on conflict (version) do update set title=excluded.title, body=excluded.body, is_active=true;
commit;
