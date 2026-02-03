#!/usr/bin/env python3
import json

# Read the Firebase service account JSON
with open('firebase-service-account.json', 'r') as f:
    data = json.load(f)

# The private_key field will have actual newlines after JSON parsing
# No need to replace - JSON parser already handles it correctly
# Write it back to ensure it's in proper JSON format
with open('firebase-service-account.json', 'w') as f:
    json.dump(data, f, indent=2)

print("Firebase service account JSON fixed!")
print(f"Private key length: {len(data.get('private_key', ''))}")
print(f"Private key starts with: {data.get('private_key', '')[:50]}")
print(f"Has newlines: {'\\n' in data.get('private_key', '')}")
