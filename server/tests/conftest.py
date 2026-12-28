import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("HF_DB", ":memory:")
os.environ.setdefault("HF_KEY", "")            # temporary signing key
os.environ.setdefault("HF_BACKGROUND", "0")    # no background loops in tests
os.environ.setdefault("HF_DEMO", "1")          # the demo controls are tested too (off by default on a site)


@pytest.fixture
def conn():
    from app import db
    c = db.connect(":memory:")
    db.init_schema(c)
    yield c
    c.close()


@pytest.fixture
def client():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        yield c
