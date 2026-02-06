# Build stage
FROM node:20-alpine as builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm install

# Copy entire src directory
COPY src ./src

# Build TypeScript
RUN npm run build

# Runtime stage
FROM node:20-alpine

WORKDIR /app

# Install curl and bash for entrypoint
RUN apk add --no-cache curl bash netcat-openbsd

# Copy package files
COPY package*.json ./

# Install production dependencies only
RUN npm install --production

# Copy built application from builder
COPY --from=builder /app/dist ./dist

# Copy entire src directory (for views and styles) - needed for EJS templates
COPY src ./src

# Copy uploads folder
COPY uploads ./uploads

# NOTE: .env file is NOT copied - it's created at runtime by entrypoint.sh

# Copy entrypoint script
COPY entrypoint.sh .
RUN sed -i 's/\r$//' entrypoint.sh
RUN chmod +x entrypoint.sh

# Create and initialize directories
RUN mkdir -p uploads \
    && mkdir -p src/views

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3000

# Expose port
EXPOSE 3000

# Health check - increased start-period to allow database initialization
HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Start with entrypoint
CMD ["/bin/bash", "./entrypoint.sh"]
