"""
Salary PDF parser — extracts salary fields from uploaded payslip PDFs.
Works best with text-based PDFs (HTML-generated). Returns partial results
for scanned PDFs; unfound fields are None/0.
"""
import io
import re
import logging
from typing import Optional

logger = logging.getLogger(__name__)


def _to_float(s: str) -> float:
    if not s:
        return 0.0
    cleaned = re.sub(r'[₹Rs,\s]', '', str(s))
    try:
        return float(cleaned)
    except ValueError:
        return 0.0


def _extract_text(data: bytes) -> tuple[str, list]:
    """Return (full_text, tables) from PDF bytes using pdfplumber."""
    import pdfplumber
    full_text = ''
    all_tables: list = []
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for page in pdf.pages:
            full_text += (page.extract_text() or '') + '\n'
            for tbl in (page.extract_tables() or []):
                all_tables.append(tbl)
    return full_text, all_tables


def _find_text(text: str, *labels: str) -> Optional[str]:
    for label in labels:
        pattern = rf'{re.escape(label)}\s+([A-Z0-9][^\n\r\t]{{1,40}}?)(?:\s{{2,}}|\t|\n|$)'
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            val = m.group(1).strip()
            if val:
                return val
    return None


def _find_amount(text: str, *labels: str) -> Optional[float]:
    """Find the first number that appears after a label on the same line.
    Returns None when no label matched at all (caller can then fall back to
    table lookup). Returns 0.0 when the label WAS found but the value is 0."""
    for label in labels:
        pattern = rf'{re.escape(label)}[^\d\n\r]*?([\d][\d,]*(?:\.\d+)?)'
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            return _to_float(m.group(1))
    return None


def _table_lookup(tables: list) -> dict:
    """Extract salary figures from PDF table structures."""
    found: dict = {}
    FIELD_MAP = {
        'basic': 'basic',
        'hra': 'hra',
        'house rent allowance': 'hra',
        'food allowance': 'food_allowance',
        'food allow': 'food_allowance',
        'lta': 'lta',
        'leave travel': 'lta',
        'conveyance': 'conveyance',
        'special allowance': 'special_allowance',
        'provident fund': 'provident_fund',
        'pf': 'provident_fund',
        'professional tax': 'professional_tax',
        'prof tax': 'professional_tax',
        'income tax': 'income_tax',
        'advance / loan': 'advance_loan',
        'advance/loan': 'advance_loan',
        'advance loan': 'advance_loan',
        'other deduction': 'other_deduction',
        'other deductions': 'other_deduction',
    }
    for table in tables:
        for row in (table or []):
            cells = [str(c or '').strip() for c in row]
            # Walk pairs of adjacent cells
            for i in range(len(cells) - 1):
                key = cells[i].lower().strip()
                val = cells[i + 1]
                if not key or not val:
                    continue
                for pattern, field in FIELD_MAP.items():
                    if pattern in key and field not in found:
                        amount = _to_float(val)
                        if amount >= 0:
                            found[field] = amount
    return found


def validate_payslip_pdf(data: bytes) -> tuple[bool, str]:
    """
    Check that the PDF looks like an Artelus salary slip.
    Returns (True, "") on success or (False, reason) on failure.
    """
    try:
        text, _ = _extract_text(data)
    except Exception:
        return False, "Could not read the PDF. Make sure it is a valid, text-based PDF file."

    text_lower = text.lower()

    # Must contain the company identifier
    company_ok = "artelus" in text_lower or "artificial learning systems" in text_lower
    if not company_ok:
        return False, "Invalid payslip: company name not found. Please upload an Artelus salary slip."

    # Must contain core payslip structure
    required = ["basic", "net pay", "total earnings", "total deductions", "provident fund"]
    missing = [kw for kw in required if kw not in text_lower]
    if missing:
        return False, (
            f"Invalid payslip format: required fields missing ({', '.join(missing)}). "
            "Please upload the correct Artelus salary slip PDF."
        )

    return True, ""


def parse_salary_pdf(data: bytes) -> dict:
    """
    Parse a salary slip PDF and return a dict of extracted fields.
    Fields not found are returned as None (text) or 0.0 (numeric).
    Never raises — returns empty/partial results on any error.
    """
    result: dict = {
        'employee_code': None,
        'pan': None,
        'aadhar': None,
        'uan': None,
        'basic': None,
        'hra': None,
        'food_allowance': None,
        'lta': None,
        'conveyance': None,
        'special_allowance': None,
        'provident_fund': None,
        'professional_tax': None,
        'income_tax': None,
        'advance_loan': None,
        'other_deduction': None,
    }

    try:
        text, tables = _extract_text(data)
    except ImportError:
        logger.warning("pdfplumber not installed — PDF parsing skipped")
        return result
    except Exception as exc:
        logger.warning("PDF text extraction failed: %s", exc)
        return result

    try:
        # ── Text-field extraction ──────────────────────────────────────
        emp_code = _find_text(text, 'Employee ID', 'Emp ID', 'Employee Code')
        if emp_code:
            # Keep only the first token that looks like an ID
            token = emp_code.split()[0]
            if re.match(r'^[A-Z0-9]{3,15}$', token):
                result['employee_code'] = token

        pan_raw = _find_text(text, 'PAN')
        if pan_raw:
            m = re.search(r'[A-Z]{5}\d{4}[A-Z]', pan_raw)
            if m:
                result['pan'] = m.group(0)

        aadhar_raw = _find_text(text, 'AADHAR', 'Aadhaar', 'Aadhaar No')
        if aadhar_raw:
            digits = re.sub(r'\D', '', aadhar_raw)
            if len(digits) == 12:
                result['aadhar'] = digits

        uan_raw = _find_text(text, 'UAN')
        if uan_raw:
            digits = re.sub(r'\D', '', uan_raw)
            if 10 <= len(digits) <= 13:
                result['uan'] = digits

        # ── Earnings ─────────────────────────────────────────────────
        TEXT_FIELDS = [
            ('basic',            ('Basic',)),
            ('hra',              ('HRA', 'House Rent Allowance')),
            ('food_allowance',   ('Food Allowance', 'Food Allow', 'Food Allw')),
            ('lta',              ('LTA', 'Leave Travel Allowance')),
            ('conveyance',       ('Conveyance',)),
            ('special_allowance',('Special Allowance',)),
            ('provident_fund',   ('Provident Fund', 'PF')),
            ('professional_tax', ('Professional Tax', 'Prof Tax', 'Prof. Tax')),
            ('income_tax',       ('Income Tax',)),
            ('advance_loan',     ('Advance / Loan', 'Advance/Loan')),
            ('other_deduction',  ('Other Deduction', 'Other Deductions')),
        ]
        for field, labels in TEXT_FIELDS:
            v = _find_amount(text, *labels)
            if v is not None:
                result[field] = v

        # ── Table-based extraction (fills gaps missed by text scan) ───
        table_data = _table_lookup(tables)
        for field, value in table_data.items():
            if result.get(field) is None:
                result[field] = value

        # Ensure all numeric fields have a float value (not None)
        for field in ('basic','hra','food_allowance','lta','conveyance','special_allowance',
                      'provident_fund','professional_tax','income_tax','advance_loan','other_deduction'):
            if result.get(field) is None:
                result[field] = 0.0

        parsed_count = sum(1 for v in result.values() if v)
        logger.info("PDF parsed: %d fields extracted", parsed_count)

    except Exception as exc:
        logger.warning("PDF field extraction error: %s", exc)

    return result
