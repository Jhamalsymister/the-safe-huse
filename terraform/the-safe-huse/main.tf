terraform {
  required_version = ">= 1.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

variable "aws_region" {
  description = "AWS region for deployment"
  type        = string
  default     = "us-east-1"
}

variable "instance_type" {
  description = "EC2 instance type"
  type        = string
  default     = "t3.micro"
}

variable "app_name" {
  description = "Application name prefix"
  type        = string
  default     = "the-safe-huse"
}

variable "ssh_key_name" {
  description = "EC2 SSH key pair name"
  type        = string
  default     = "the-safe-huse-key"
}

provider "aws" {
  region = var.aws_region
}

resource "aws_vpc" "the_safe_huse_vpc" {
  cidr_block = "10.0.0.0/16"

  tags = {
    Name        = "${var.app_name}-vpc"
    Environment = "production"
  }
}

resource "aws_subnet" "the_safe_huse_subnet" {
  vpc_id     = aws_vpc.the_safe_huse_vpc.id
  cidr_block = "10.0.1.0/24"

  map_public_ip_on_launch = true

  tags = {
    Name        = "${var.app_name}-subnet"
    Environment = "production"
  }
}

resource "aws_internet_gateway" "the_safe_huse_igw" {
  vpc_id = aws_vpc.the_safe_huse_vpc.id

  tags = {
    Name        = "${var.app_name}-igw"
    Environment = "production"
  }
}

resource "aws_route_table" "the_safe_huse_rt" {
  vpc_id = aws_vpc.the_safe_huse_vpc.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.the_safe_huse_igw.id
  }

  tags = {
    Name        = "${var.app_name}-rt"
    Environment = "production"
  }
}

resource "aws_route_table_association" "the_safe_huse_rta" {
  subnet_id      = aws_subnet.the_safe_huse_subnet.id
  route_table_id = aws_route_table.the_safe_huse_rt.id
}

resource "aws_security_group" "the_safe_huse_sg" {
  name        = "${var.app_name}-sg"
  description = "Security group for the-safe-huse application"
  vpc_id      = aws_vpc.the_safe_huse_vpc.id

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.app_name}-sg"
    Environment = "production"
  }
}

resource "aws_instance" "the_safe_huse_app" {
  ami           = data.aws_ami.ubuntu.id
  instance_type = var.instance_type
  subnet_id     = aws_subnet.the_safe_huse_subnet.id
  vpc_security_group_ids = [aws_security_group.the_safe_huse_sg.id]
  key_name      = var.ssh_key_name

  user_data = <<-EOF
              #!/bin/bash
              apt-get update -y
              apt-get install -y python3-pip python3-venv git
              git clone https://github.com/Jhamalsymister/the-safe-huse.git /opt/the-safe-huse
              cd /opt/the-safe-huse
              python3 -m venv venv
              source venv/bin/activate
              pip install -r requirements.txt
              nohup python michaels_house_game.py > app.log 2>&1 &
              EOF

  tags = {
    Name        = "${var.app_name}-app"
    Environment = "production"
  }
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"]
  }
}

output "instance_public_ip" {
  value       = aws_instance.the_safe_huse_app.public_ip
  description = "Public IP of the-safe-huse application instance"
}

output "instance_id" {
  value       = aws_instance.the_safe_huse_app.id
  description = "EC2 instance ID"
}
