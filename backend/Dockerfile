FROM golang:1.26 AS base
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download

FROM base AS dev
RUN go install github.com/air-verse/air@v1.67.5
CMD ["air"]

FROM base AS build
COPY . .
# distroless/static には C のライブラリがないので、C に頼らない実行ファイルにする
RUN CGO_ENABLED=0 go build -trimpath -o /out/api .

FROM gcr.io/distroless/static-debian13:nonroot AS prod
COPY --from=build /out/api /api
ENTRYPOINT ["/api"]
