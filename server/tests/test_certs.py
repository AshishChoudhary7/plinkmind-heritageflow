import ipaddress
import sys
from pathlib import Path

from cryptography import x509

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
import make_certs  # noqa: E402


def test_server_cert_covers_ip_and_name_and_is_signed_by_ca(tmp_path):
    cert = make_certs.make_server_cert(tmp_path, ["127.0.0.1", "192.168.8.10"])
    san = cert.extensions.get_extension_for_class(x509.SubjectAlternativeName).value
    assert ipaddress.ip_address("192.168.8.10") in san.get_values_for_type(x509.IPAddress)
    assert "demofort.lan" in san.get_values_for_type(x509.DNSName)
    ca = x509.load_pem_x509_certificate((tmp_path / "ca.crt").read_bytes())
    cert.verify_directly_issued_by(ca)
    # phones reject server certificates that last too long
    assert (cert.not_valid_after_utc - cert.not_valid_before_utc).days <= 397


def test_ca_is_reused_so_phones_need_installing_only_once(tmp_path):
    make_certs.make_server_cert(tmp_path, ["127.0.0.1"])
    first = (tmp_path / "ca.crt").read_bytes()
    make_certs.make_server_cert(tmp_path, ["127.0.0.1", "10.0.0.5"])
    assert (tmp_path / "ca.crt").read_bytes() == first
