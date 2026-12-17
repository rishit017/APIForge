# APIForge

APIForge is a web-based API testing and development tool inspired by Postman. It provides a single workspace for sending HTTP requests, inspecting responses, managing collections, and documenting APIs.

The idea behind this project was to build a browser-based platform where developers can test and manage APIs without installing additional software.

## Live Demo

https://apiforge-hnc2.onrender.com/

## Features

- Send GET, POST, PUT, PATCH and DELETE requests.
- View response body, status codes and response time.
- Organize API requests into collections and folders.
- Save requests for future use.
- Manage query parameters, headers and authorization.
- Create and manage environment variables.
- View request history and saved responses.
- Create personal and team workspaces.
- Register and log in to access saved data.
- Create API documentation.
- Light and dark mode support.

## Tech Stack

| Technology | Purpose |
|------------|---------|
| JavaScript | Application logic |
| Node.js | Backend runtime |
| MongoDB | Database |
| MongoDB Atlas | Cloud database hosting |
| JWT | User authentication |
| Render | Application deployment |
| Git & GitHub | Version control |

## Getting Started

### Prerequisites

- Node.js
- npm
- MongoDB Atlas account
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/rishit017/APIForge.git
```

Navigate to the project directory:

```bash
cd APIForge
```

Install the dependencies:

```bash
npm install
```

Create a `.env` file in the project root and configure the required environment variables.

```env
NODE_ENV=development
BIND_HOST=0.0.0.0
PORT=10000
APP_ORIGIN=http://localhost:10000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
ENCRYPTION_KEY=your_encryption_key
```

Build and start the application:

```bash
npm run build
npm start
```

Open the application in your browser:

```text
http://localhost:10000
```

## How It Works

1. Create an account or log in.
2. Open your personal workspace.
3. Create a new API request.
4. Select an HTTP method and enter the API endpoint.
5. Configure headers, parameters or the request body if required.
6. Send the request and inspect the response.
7. Save the request inside a collection for future use.

## Deployment

The application is hosted on Render, with MongoDB Atlas used for persistent data storage.

Since the application uses a free hosting instance, the first request after a period of inactivity may take longer than usual.

## Future Improvements

- WebSocket support.
- GraphQL support.
- Advanced response visualization.
- Performance improvements.
- More customization options.

## Contributing

Suggestions, bug reports and pull requests are welcome.

## Author

**Rishit Rajput**

- GitHub: https://github.com/rishit017
- LinkedIn: https://www.linkedin.com/in/rishit017/
