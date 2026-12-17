# SuperUpload 🚀

**A Cloud-Based File Storage and Sharing API**

SuperUpload is a cloud storage backend built with Node.js and TypeScript that provides secure file management, hierarchical folder organization, and resource sharing. It leverages **AWS S3** for object storage and **PostgreSQL** for managing file metadata, user information, and folder relationships.

The application provides APIs for uploading, organizing, retrieving, and sharing files, with authentication and access-control mechanisms to protect user resources.

## ✨ Features

### 📁 File Management
- Upload and manage files using AWS S3 object storage.
- Generate pre-signed URLs for secure file previews and access.
- Organize files into folders and nested subfolders.
- Search, sort, and paginate file listings.
- Support soft deletion and restoration of files.

### 📂 Folder Management
- Create, rename, and delete folders.
- Support hierarchical folder structures through parent-child relationships.
- Retrieve folder contents, including nested folders and associated files.
- Manage folder organization independently.

### 🔗 Resource Sharing
- Generate shareable links for files and folders.
- Support token-based resource sharing.
- Configure link expiration for controlled access.
- Track sharing activity and access information.

### 🔐 Authentication & Security
- JWT-based authentication.
- Password hashing using bcrypt.
- Cookie-based token handling.
- Protected routes and authenticated resource access.

### ☁️ Cloud Storage
- AWS S3 integration for scalable object storage.
- Pre-signed URL generation for temporary access.
- Separate file metadata management and binary object storage.

### 🐳 Development & Deployment
- Dockerized application environment.
- Docker Compose orchestration.
- PostgreSQL container with persistent volume storage.
- Hot reloading during development.
- Prisma database migrations and client generation.

## 🛠️ Tech Stack

| Category | Technologies |
|---|---|
| Runtime | Node.js |
| Language | TypeScript |
| Backend | Express.js 5 |
| Database | PostgreSQL |
| ORM | Prisma |
| Cloud Storage | AWS S3 |
| Authentication | JWT, bcrypt |
| File Uploads | Multer |
| Containerization | Docker, Docker Compose |
| Development | Nodemon, tsx |

## 🏗️ Architecture

SuperUpload follows a backend API architecture with separate responsibilities for application logic, relational metadata, and object storage.

```text
                  Client Application
                         |
                         |
                  Express REST API
                         |
          +--------------+--------------+
          |              |              |
     Authentication  File Manager   Folder Manager
          |              |              |
          +--------------+--------------+
                         |
                  PostgreSQL
                    (Prisma)
                         |
                  AWS S3 Storage
                         |
                  File Objects
```

**Core Components:**

- **Express API:** Handles incoming HTTP requests and application workflows.
- **Authentication:** Manages user identity and protected resource access.
- **PostgreSQL:** Stores relational data, including file metadata and folder structures.
- **Prisma:** Provides database access and schema management.
- **AWS S3:** Stores uploaded file objects and supports pre-signed access URLs.

## ⚙️ Getting Started

### Prerequisites

Ensure the following tools are installed:

- Node.js
- npm
- Docker and Docker Compose
- AWS account with an S3 bucket
- PostgreSQL (optional when using Docker Compose)

### 1. Clone the Repository

```bash
git clone https://github.com/Prasanna-cpu/SuperUpload.git

cd SuperUpload
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root.

```env
# Application
PORT=3000

# Database
POSTGRES_USER=superupload
POSTGRES_PASSWORD=your_password
POSTGRES_DB=superuploadDB
POSTGRES_PORT=5433

DATABASE_URL=postgresql://superupload:your_password@localhost:5433/superuploadDB?schema=public

# Authentication
JWT_SECRET=your_jwt_secret

# AWS S3
AWS_REGION=your_aws_region
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_S3_BUCKET=your_bucket_name
```

Make sure the environment variable names match the application's configuration.

### 4. Generate Prisma Client

```bash
npm run db:generate
```

### 5. Run Database Migrations

```bash
npm run db:migrate
```

### 6. Start the Development Server

```bash
npm run dev
```

The API server will be available at:

```text
http://localhost:3000
```

## 🐳 Running with Docker

SuperUpload includes Docker and Docker Compose configurations for running the application alongside PostgreSQL.

Start the application:

```bash
docker compose up --build
```

Run in detached mode:

```bash
docker compose up --build -d
```

View container logs:

```bash
docker compose logs -f app
```

Stop the application:

```bash
docker compose down
```

To stop containers and remove the database volume:

```bash
docker compose down -v
```

**Note:** Removing volumes permanently deletes the persisted PostgreSQL data.

## 📜 Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server with Nodemon |
| `npm run build` | Compile TypeScript |
| `npm start` | Start the compiled application |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:migrate` | Run development migrations |
| `npm run db:deploy` | Apply production migrations |
| `npm run db:studio` | Open Prisma Studio |

## 🔒 Security Considerations

- Keep AWS credentials and JWT secrets in environment variables.
- Never commit `.env` files to version control.
- Use appropriately scoped AWS IAM permissions for S3 access.
- Validate uploaded files before processing.
- Restrict access to private resources through authentication and authorization.
- Use expiring pre-signed URLs instead of exposing permanent storage credentials.

## 🚀 Future Improvements

- Resumable and multipart file uploads.
- File versioning and revision history.
- Storage quota management and usage analytics.
- Background processing for large file uploads.
- Rate limiting and enhanced API security.
- Automated API documentation with Swagger/OpenAPI.
- Automated testing and CI/CD integration.

## 👨‍💻 Author

**Prasanna Kumar M**

- GitHub: [@Prasanna-cpu](https://github.com/Prasanna-cpu)

---

⭐ If you find this project interesting, consider giving the repository a star!
