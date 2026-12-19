"""Run: streamlit run sketch_streamlit_app.py  (secrets.toml: API_URL = "https://<id>.execute-api.<region>.amazonaws.com/endpoint")"""
import requests, streamlit as st

URL = st.secrets["API_URL"]          # https://abc123.execute-api.us-east-1.amazonaws.com/endpoint

st.title("Text scorer")
key  = st.text_input("Key")
data = st.text_area("Data")

if st.button("Send"):
    r = requests.post(URL, json={"key": key, "data": data}, timeout=20)
    if r.ok:
        st.json(r.json())
    else:
        st.error(f"{r.status_code}: {r.text}")
