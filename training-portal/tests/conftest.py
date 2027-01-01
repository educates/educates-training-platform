import os
import sys

# Make the Django project importable. The modules tested here import nothing
# from Django, so the tests need neither its settings nor mod_wsgi.
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../src")))
