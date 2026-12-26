import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from recommender.model import Recommender  # noqa: E402


@pytest.fixture(scope="session")
def rec():
    return Recommender(ROOT)
