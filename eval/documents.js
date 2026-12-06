// The evaluation set: 30 synthetic KMRL-style documents with hand-written answers.
// Every document is fictional and marked SAMPLE. Labels:
//   docType     - the correct type
//   departments - correct departments, the main one first (the main one must be found)
//   deadlines   - every obligation date (YYYY-MM-DD) a careful reader would extract
// Relative deadlines ("within 10 days of this notice dated ...") are counted from the
// document's own date, so the answer does not depend on when the evaluation runs.
module.exports = [
  { id: 'E01', docType: 'safety_circular', departments: ['SAF', 'MNT'], deadlines: ['2026-12-20'], lines: [
    'SAFETY CIRCULAR No. SAF/2026/41        Date: 01.12.2026',
    'Subject: Refilling of portable fire extinguishers at all stations',
    'The annual hydrostatic test and refilling of all portable fire extinguishers at stations and the Muttom depot',
    'shall be completed on or before 20.12.2026. Station controllers shall record the refill date on each unit.',
    'Maintenance shall arrange the vendor visit schedule. Safety Officer will audit compliance.'] },
  { id: 'E02', docType: 'invoice', departments: ['FIN'], deadlines: ['2027-01-05'], lines: [
    'TAX INVOICE   Invoice No: KCL/INV/2026/889   Invoice Date: 04.12.2026',
    'Vendor: Kerala Cleanline Services Pvt Ltd, Ernakulam',
    'Bill to: Kochi Metro Rail Limited, Finance Department',
    'Housekeeping services for November 2026 at 25 stations: Rs 18,40,000 + GST 18%: Rs 3,31,200',
    'Total payable: Rs 21,71,200. Payment due on or before 05.01.2027.'] },
  { id: 'E03', docType: 'job_card', departments: ['MNT'], deadlines: [], lines: [
    'JOB CARD No. MNT/JC/2026/3317     Date: 02.12.2026',
    'Asset: Trainset TS05, Car 2, saloon air-conditioning unit',
    'Fault: Low cooling reported by train operator on Aluva-bound service',
    'Work done: Condenser coil cleaned, refrigerant topped up, thermostat recalibrated.',
    'Result: Cooling restored to 22 C. Unit tested for 2 hours. Job closed by Depot Technician R. Shaji.'] },
  { id: 'E04', docType: 'regulatory_notice', departments: ['SAF'], deadlines: ['2026-12-12'], lines: [
    'Office of the Commissioner of Metro Rail Safety, Southern Circle',
    'Ref: CMRS/SC/KMRL/2026/77        Date: 02.12.2026',
    'Subject: Platform screen door interlock failure at Kaloor station',
    'KMRL shall submit a detailed root cause analysis and corrective action report',
    'to this office within 10 days of the date of this notice.'] },
  { id: 'E05', docType: 'policy', departments: ['HR'], deadlines: ['2026-12-15'], lines: [
    'HUMAN RESOURCES DEPARTMENT - POLICY UPDATE       Date: 01.12.2026',
    'Subject: Revised leave policy for operations staff, effective 01.01.2027',
    'Shift staff may now carry forward up to 15 days of earned leave.',
    'All employees must submit their preferred leave calendar for January to March 2027',
    'through the HR portal on or before 15.12.2026.'] },
  { id: 'E06', docType: 'tender', departments: ['FIN'], deadlines: ['2026-12-18'], lines: [
    'NOTICE INVITING TENDER  No. KMRL/FIN/T/2026/52       Date: 28.11.2026',
    'Work: Supply and installation of ticket vending machines at 6 stations',
    'Estimated cost: Rs 2.4 crore. Earnest money deposit: Rs 4,80,000.',
    'Pre-bid queries, if any, may be sent by email.',
    'Last date and time for submission of bids: 18.12.2026, 3:00 PM.'] },
  { id: 'E07', docType: 'minutes', departments: ['OPS', 'ENG'], deadlines: ['2026-12-31', '2027-01-15'], lines: [
    'MINUTES OF THE OPERATIONS REVIEW MEETING held on 03.12.2026',
    'Present: Director (Operations), Chief Engineer, General Manager (Operations)',
    'Item 1: Peak-hour crowding at Edappally. Decision: Operations shall revise the weekday timetable',
    'to add two peak services and circulate it by 31.12.2026.',
    'Item 2: Engineering shall submit a feasibility study for half-height platform screen doors by 15.01.2027.'] },
  { id: 'E08', docType: 'drawing', departments: ['ENG'], deadlines: ['2026-12-10'], lines: [
    'DRAWING TRANSMITTAL   Drawing No. KMRL/ENG/VIA/2026/118 Rev C     Issue date: 03.12.2026',
    'Title: Elastomeric bearing replacement detail, viaduct pier P-212',
    'Changes in Rev C: bearing size revised to 450 x 600 mm; jacking points relocated.',
    'Comments, if any, shall be sent to the design office within 7 days of the issue date.'] },
  { id: 'E09', docType: 'correspondence', departments: ['OPS'], deadlines: [], lines: [
    'Letter No. KSRTC/EKM/2026/615      Date: 30.11.2026',
    'From: District Transport Officer, KSRTC Ernakulam',
    'To: General Manager (Operations), Kochi Metro Rail Limited',
    'Subject: Feeder bus timings at Vyttila hub',
    'We acknowledge your request to align feeder services with metro arrivals and will share revised timings shortly.'] },
  { id: 'E10', docType: 'invoice', departments: ['FIN'], deadlines: ['2026-12-13'], lines: [
    'TAX INVOICE  Invoice No: PSI/2026/1290    Invoice Date: 28.11.2026',
    'Vendor: Periyar Signal Integrators, Kalamassery',
    'Annual maintenance of axle counters, Aluva-Pettah line: Rs 6,20,000 + GST 18%',
    'Payment terms: Net 15 days from the invoice date.'] },
  { id: 'E11', docType: 'safety_circular', departments: ['SAF', 'OPS'], deadlines: ['2026-12-20'], lines: [
    'SAFETY CIRCULAR No. SAF/2026/44        Date: 05.12.2026',
    'Subject: Crowd management during the Christmas and New Year period',
    'Heavy footfall is expected at MG Road and Ernakulam South between 24.12.2026 and 01.01.2027.',
    'Station managers shall submit a staff deployment and crowd control plan to the Safety Officer by 20.12.2026.'] },
  { id: 'E12', docType: 'job_card', departments: ['MNT'], deadlines: ['2027-01-09'], lines: [
    'JOB CARD No. MNT/JC/2026/3402     Date: 04.12.2026',
    'Asset: Escalator ESC-07, Edappally station, northbound',
    'Fault: Step chain noise. Work done: step chain replaced, handrail tension adjusted.',
    'Follow-up: a load test and vibration inspection is due on 09.01.2027.'] },
  { id: 'E13', docType: 'regulatory_notice', departments: ['ENG', 'SAF'], deadlines: ['2027-01-31'], lines: [
    'Government of Kerala, Public Works Department (Structures)',
    'Ref: PWD/STR/2026/903          Date: 01.12.2026',
    'Subject: Periodic structural audit of elevated metro stations',
    'Kochi Metro Rail Limited shall complete the structural audit of all elevated stations',
    'and submit the audit report with photographs on or before 31.01.2027.'] },
  { id: 'E14', docType: 'policy', departments: ['HR'], deadlines: ['2027-02-28'], lines: [
    'HUMAN RESOURCES DEPARTMENT - TRAINING POLICY       Date: 02.12.2026',
    'Subject: Mandatory passenger assistance and disability awareness training',
    'All station and customer-facing staff shall complete the online training module',
    'and pass the assessment on or before 28.02.2027.'] },
  { id: 'E15', docType: 'tender', departments: ['ENG'], deadlines: ['2027-01-22'], lines: [
    'NOTICE INVITING TENDER  No. KMRL/ENG/T/2026/61       Date: 04.12.2026',
    'Work: Civil works for the Kakkanad extension, package C3 (two elevated stations)',
    'Estimated cost: Rs 148 crore. Period of completion: 24 months.',
    'Bids along with the earnest money deposit shall be submitted online on or before 22.01.2027.'] },
  { id: 'E16', docType: 'minutes', departments: ['HR'], deadlines: [], lines: [
    'MINUTES OF THE JOINT CONSULTATIVE MEETING held on 29.11.2026',
    'Present: General Manager (HR), staff union representatives',
    'Item 1: Canteen facilities at Muttom depot discussed; members appreciated the new menu.',
    'Item 2: Union thanked management for the revised shift allowance.',
    'The meeting ended with a vote of thanks.'] },
  { id: 'E17', docType: 'correspondence', departments: ['FIN'], deadlines: ['2026-12-25'], lines: [
    'Office of the Accountant General (Audit), Kerala',
    'Letter No. AG/AUD/KMRL/2026/208       Date: 25.11.2026',
    'Subject: Audit query on fare revenue reconciliation for 2025-26',
    'You are requested to furnish your reply with supporting documents within 30 days of the date of this letter.'] },
  { id: 'E18', docType: 'safety_circular', departments: ['MNT', 'SAF'], deadlines: ['2026-12-15'], lines: [
    'SAFETY CIRCULAR No. RS/2026/12        Date: 03.12.2026',
    'Subject: Inspection of bogie frames for hairline cracks',
    'Following a crack found on TS09, ultrasonic inspection of bogie frames of all trainsets',
    'shall be completed by the Rolling Stock maintenance team by 15.12.2026.'] },
  { id: 'E19', docType: 'invoice', departments: ['FIN'], deadlines: ['2026-12-12'], lines: [
    'KERALA STATE ELECTRICITY BOARD - HT ELECTRICITY BILL',
    'Consumer: Kochi Metro Rail Limited, Muttom traction substation   Bill date: 01.12.2026',
    'Energy charges for November 2026: Rs 1,86,40,000',
    'Due date for payment: 12.12.2026. A surcharge applies after the due date.'] },
  { id: 'E20', docType: 'job_card', departments: ['MNT', 'ENG'], deadlines: [], lines: [
    'JOB CARD No. SIG/JC/2026/771     Date: 03.12.2026',
    'Asset: Point machine P-14, Muttom depot entry, signalling',
    'Work done: Quarterly maintenance. Detection contacts cleaned, throw force measured at 3.1 kN.',
    'Result: All parameters within limits. Job closed.'] },
  { id: 'E21', docType: 'regulatory_notice', departments: ['FIN'], deadlines: ['2027-01-31'], lines: [
    'Income Tax Department - Notice regarding TDS compliance',
    'Ref: ITD/TDS/KOCHI/2026/1145      Date: 30.11.2026',
    'The deductor, Kochi Metro Rail Limited, is reminded to file the quarterly TDS statement',
    'for the quarter October to December 2026 on or before 31.01.2027.'] },
  { id: 'E22', docType: 'policy', departments: ['SAF'], deadlines: [], lines: [
    'SAFETY POLICY - PERSONAL PROTECTIVE EQUIPMENT       Date: 01.12.2026',
    'All staff working on the track, in substations or at height must wear a helmet, safety shoes',
    'and a high-visibility jacket. Work at height above 2 metres requires a full-body harness.',
    'Supervisors are responsible for enforcement.'] },
  { id: 'E23', docType: 'minutes', departments: ['SAF'], deadlines: ['2026-12-30'], lines: [
    'MINUTES OF THE SAFETY COMMITTEE MEETING held on 02.12.2026',
    'Item 1: Review of incidents in November: two minor slips at stations, no injuries.',
    'Item 2: Decision: The Safety department shall conduct an evacuation mock drill at Aluva station by 30.12.2026.'] },
  { id: 'E24', docType: 'correspondence', departments: ['REC'], deadlines: ['2026-12-31'], lines: [
    'Internal memo No. ADM/REC/2026/39       Date: 01.12.2026',
    'To: Records section',
    'Subject: Archival of closed project files from 2019',
    'All closed project files from 2019 shall be indexed and transferred to the central archive by 31.12.2026.'] },
  { id: 'E25', docType: 'tender', departments: ['OPS'], deadlines: ['2027-01-05'], lines: [
    'NOTICE INVITING TENDER  No. KMRL/OPS/T/2026/18       Date: 02.12.2026',
    'Work: Station facility management services (cleaning, help desk, parking) for 3 years',
    'Bids must be submitted through the e-procurement portal by 05.01.2027.'] },
  { id: 'E26', docType: 'drawing', departments: ['ENG'], deadlines: [], lines: [
    'DRAWING TRANSMITTAL   Drawing No. KMRL/ENG/ARCH/2026/044 Rev A     Issue date: 30.11.2026',
    'Title: Bilingual wayfinding signage layout, Maharaja College station concourse',
    'Sign types S1 to S9 shown in English and Malayalam. For information.'] },
  { id: 'E27', docType: 'safety_circular', departments: ['SAF', 'OPS'], deadlines: ['2026-12-07'], lines: [
    'SAFETY CIRCULAR No. SAF/2026/45        Date: 04.12.2026',
    'Subject: Revised standard operating procedure for lift entrapment',
    'The revised SOP is attached. Every station controller shall read it and acknowledge',
    'receipt to the Safety Officer within 3 days of the date of this circular.'] },
  { id: 'E28', docType: 'invoice', departments: ['FIN'], deadlines: ['2027-01-20'], lines: [
    'TAX INVOICE  Invoice No: MSL/2026/0071    Invoice Date: 05.12.2026',
    'Vendor: Malabar Security Limited',
    'Security services at 25 stations, November 2026: Rs 32,10,000 + GST 18%',
    'Kindly arrange payment by 20.01.2027.'] },
  { id: 'E29', docType: 'regulatory_notice', departments: ['OPS'], deadlines: ['2027-01-05'], lines: [
    'Ministry of Housing and Urban Affairs - Advisory',
    'Ref: MoHUA/UT/2026/330      Date: 28.11.2026',
    'Subject: Monthly reporting of automatic fare collection downtime',
    'Metro operators shall report AFC downtime every month by the 5th of the following month.',
    'The first report, for December 2026, is due by 05.01.2027.'] },
  { id: 'E30', docType: 'correspondence', departments: ['HR'], deadlines: ['2026-12-15'], lines: [
    'Letter No. HR/APPT/2026/112      Date: 01.12.2026',
    'To: Ms. A. Raveendran',
    'Subject: Offer of appointment as Station Controller',
    'You are requested to report for joining at the KMRL head office, Kaloor, on or before 15.12.2026',
    'with the original certificates listed in Annexure A.'] },
];
