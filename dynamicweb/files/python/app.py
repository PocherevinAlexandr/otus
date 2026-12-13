from flask import Flask
import platform

app = Flask(__name__)

@app.route("/")
def hello():
    return f"Hello from Python Flask ({platform.python_version()}) via Gunicorn!\n"
