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


def _find_amount(text: str, *labels: str) -> float:
    """Find the first number that appears after a label on the same line.
    Tolerant of trailing label characters (e.g. 'Food Allowannce' for label
    'Food Allow'), the ₹/Rs symbol, and arbitrary spacing. Stops at the first
    digit and never crosses a line break."""
    for label in labels:
        pattern = rf'{re.escape(label)}[^\d\n\r]*?([\d][\d,]*(?:\.\d+)?)'
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            v = _to_float(m.group(1))
            if v > 0:
                return v
    return 0.0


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
        'advance': 'advance_loan',
        'other deduction': 'other_deduction',
        'other': 'other_deduction',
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
        'basic': 0.0,
        'hra': 0.0,
        'food_allowance': 0.0,
        'lta': 0.0,
        'conveyance': 0.0,
        'special_allowance': 0.0,
        'provident_fund': 0.0,
        'professional_tax': 0.0,
        'income_tax': 0.0,
        'advance_loan': 0.0,
        'other_deduction': 0.0,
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
        result['basic'] = _find_amount(text, 'Basic')
        result['hra'] = _find_amount(text, 'HRA', 'House Rent Allowance')
        result['food_allowance'] = _find_amount(text, 'Food Allowance', 'Food Allow', 'Food Allw')
        result['lta'] = _find_amount(text, 'LTA', 'Leave Travel Allowance')
        result['conveyance'] = _find_amount(text, 'Conveyance')
        result['special_allowance'] = _find_amount(text, 'Special Allowance')

        # ── Deductions ────────────────────────────────────────────────
        result['provident_fund'] = _find_amount(text, 'Provident Fund', 'PF')
        result['professional_tax'] = _find_amount(text, 'Professional Tax', 'Prof Tax', 'Prof. Tax')
        result['income_tax'] = _find_amount(text, 'Income Tax')
        result['advance_loan'] = _find_amount(text, 'Advance / Loan', 'Advance/Loan', 'Advance')
        result['other_deduction'] = _find_amount(text, 'Other Deduction', 'Other Deductions')

        # ── Table-based extraction (fills gaps missed by text scan) ───
        table_data = _table_lookup(tables)
        for field, value in table_data.items():
            if result.get(field) == 0.0 or result.get(field) is None:
                result[field] = value

        parsed_count = sum(1 for v in result.values() if v)
        logger.info("PDF parsed: %d fields extracted", parsed_count)

    except Exception as exc:
        logger.warning("PDF field extraction error: %s", exc)

    return result
