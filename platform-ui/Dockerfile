# Build stage
FROM node:20-alpine AS builder

WORKDIR /platform-ui

COPY package*.json ./
RUN npm install

COPY . .

ARG NEXT_PUBLIC_API_BASE_URL=http://localhost:8081
ENV NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL
ENV NEXT_DISABLE_ESLINT=1
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /platform-ui
COPY --from=builder /platform-ui ./

EXPOSE 3000
CMD ["npm", "start"]
