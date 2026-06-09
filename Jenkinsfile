pipeline {
    agent any

    environment {
        DEPLOY_PATH = '/home/satpatisani15/ArtelusHRM-portal'
        COMPOSE_FILE = 'docker-compose.prod.yml'
    }

    stages {

        stage('Checkout') {
            steps {
                echo 'Pulling latest code from GitHub...'
                checkout scm
            }
        }

        stage('Verify Environment') {
            steps {
                sh 'docker --version'
                sh 'docker compose version'
            }
        }

        stage('Deploy') {
            steps {
                echo 'Deploying with Docker Compose...'
                sh '''
                    # Copy code to deploy path
                    rsync -av --exclude='.git' --exclude='node_modules' \
                        ${WORKSPACE}/ ${DEPLOY_PATH}/

                    # Go to deploy directory
                    cd ${DEPLOY_PATH}

                    # Make sure .env exists
                    if [ ! -f .env ]; then
                        echo "ERROR: .env file is missing at ${DEPLOY_PATH}/.env"
                        exit 1
                    fi

                    # Bring down old containers and rebuild
                    docker compose -f ${COMPOSE_FILE} down --remove-orphans
                    docker compose -f ${COMPOSE_FILE} up --build -d

                    # Wait and check status
                    sleep 10
                    docker compose -f ${COMPOSE_FILE} ps
                '''
            }
        }

        stage('Health Check') {
            steps {
                echo 'Checking services are healthy...'
                sh '''
                    cd ${DEPLOY_PATH}
                    docker compose -f ${COMPOSE_FILE} ps | grep -E "running|healthy" | wc -l
                    curl -sf http://localhost/api/health || echo "Warning: health check endpoint not responding"
                '''
            }
        }
    }

    post {
        success {
            echo 'Deployment successful! HRMS is live.'
        }
        failure {
            echo 'Deployment failed. Check logs above.'
            sh 'cd ${DEPLOY_PATH} && docker compose -f ${COMPOSE_FILE} logs --tail=50 || true'
        }
    }
}
