"""Create a local certificate authority (CA) and an https certificate for the Audience Flow site server.

Phones only allow the camera (QR scanning, AR) and offline mode on secure https pages.
We make our own CA, install it once on the site's phones, and sign the server certificate with it.

Usage:
    python tools/make_certs.py                      # uses this laptop's current IP addresses
    python tools/make_certs.py --ip 192.168.8.10    # add the fixed IP the access point gives the laptop

Outputs (in demo/certs/):
    ca.crt          -> install this on the site's phones ("CA certificate")
    ca.key          -> keep private; reused so phones don't need reinstalling
    server.crt/.key -> used by the server; remade any time the IP changes
"""
import argparse
import datetime as dt
import ipaddress
import socket
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

CERT_DIR = Path(__file__).resolve().parents[1] / "certs"
HOSTNAMES = ["localhost", "demofort.lan"]


def local_ips() -> list[str]:
    ips = {"127.0.0.1"}
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            ips.add(info[4][0])
    except socket.gaierror:
        pass
    return sorted(ip for ip in ips if not ip.startswith("169.254."))  # skip unconfigured link-local


def _write(path: Path, data: bytes) -> None:
    path.write_bytes(data)


def _key_pem(key) -> bytes:
    return key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.TraditionalOpenSSL,
                             serialization.NoEncryption())


def load_or_make_ca(out: Path):
    key_p, crt_p = out / "ca.key", out / "ca.crt"
    if key_p.exists() and crt_p.exists():
        key = serialization.load_pem_private_key(key_p.read_bytes(), None)
        return key, x509.load_pem_x509_certificate(crt_p.read_bytes())
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Audience Flow Site Local CA"),
                      x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Plinkmind")])
    now = dt.datetime.now(dt.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            .not_valid_before(now - dt.timedelta(days=1)).not_valid_after(now + dt.timedelta(days=3650))
            .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
            .add_extension(x509.KeyUsage(digital_signature=True, key_cert_sign=True, crl_sign=True,
                                         content_commitment=False, key_encipherment=False, data_encipherment=False,
                                         key_agreement=False, encipher_only=False, decipher_only=False), critical=True)
            .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
            .sign(key, hashes.SHA256()))
    _write(key_p, _key_pem(key))
    _write(crt_p, cert.public_bytes(serialization.Encoding.PEM))
    return key, cert


def make_server_cert(out: Path, ips: list[str], hostnames: list[str] = HOSTNAMES) -> x509.Certificate:
    out.mkdir(parents=True, exist_ok=True)
    ca_key, ca_cert = load_or_make_ca(out)
    key = ec.generate_private_key(ec.SECP256R1())
    now = dt.datetime.now(dt.timezone.utc)
    san = [x509.DNSName(h) for h in hostnames] + [x509.IPAddress(ipaddress.ip_address(ip)) for ip in ips]
    cert = (x509.CertificateBuilder()
            .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "demofort.lan")]))
            .issuer_name(ca_cert.subject).public_key(key.public_key())
            .serial_number(x509.random_serial_number())
            # phones reject server certificates valid for more than ~13 months
            .not_valid_before(now - dt.timedelta(days=1)).not_valid_after(now + dt.timedelta(days=390))
            .add_extension(x509.SubjectAlternativeName(san), critical=False)
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
            .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_key.public_key()), critical=False)
            .sign(ca_key, hashes.SHA256()))
    _write(out / "server.key", _key_pem(key))
    _write(out / "server.crt", cert.public_bytes(serialization.Encoding.PEM))
    return cert


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ip", action="append", default=[], help="extra IP address to include (repeatable)")
    args = ap.parse_args()
    ips = sorted(set(local_ips() + args.ip))
    make_server_cert(CERT_DIR, ips)
    print(f"Certificates written to {CERT_DIR}")
    print("Valid for:", ", ".join(HOSTNAMES + ips))
    print("Install certs/ca.crt on each phone once (Android: Settings > Security > Install a certificate > CA).")


if __name__ == "__main__":
    main()
