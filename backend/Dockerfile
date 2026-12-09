# Built with the repository root as context (see docker-compose.yml) so the image can include
# flights.json, which lives at the root and is shared with local development.

# ---- Build ----
FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /workspace/backend

# Resolve dependencies in their own layer: it is only rebuilt when pom.xml changes.
COPY backend/.mvn .mvn
COPY backend/mvnw backend/pom.xml ./
RUN ./mvnw -B -q dependency:go-offline

COPY backend/src src
# Tests are run in development and CI, not while building the runtime image.
RUN ./mvnw -B -q package -DskipTests

# ---- Run ----
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN addgroup -S skypath && adduser -S skypath -G skypath
COPY --from=build /workspace/backend/target/skypath-backend.jar app.jar
COPY flights.json /app/data/flights.json
USER skypath

ENV SKYPATH_DATA_LOCATION=file:/app/data/flights.json
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
