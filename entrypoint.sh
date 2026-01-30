#!/bin/bash

# Environment variables are provided by Cloud Run
# Database connection through VPC Connector

exec node /app/dist/index.js
